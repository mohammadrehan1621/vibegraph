import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '../../../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../../../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

function run(cmd, cwd) {
  return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();
}
function write(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}
function sha256File(p) {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

const checks = [];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-md-exec-'));
const transport = new StdioClientTransport({ command: 'node', args: [path.resolve('mcp-server/dist/index.js')] });
const client = new Client({ name: 's54-md-live-exec', version: '1.0.0' }, { capabilities: {} });

try {
  write(dir, 'package.json', '{"name":"s54-md-exec","type":"module"}\n');
  write(dir, 'src/sync.mjs', 'export const sync = () => 42;\n');
  write(dir, 'docs/NOTES.md', '# Init\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);

  await client.connect(transport);
  const parse = (r) => JSON.parse(r.content[0].text);
  const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 42) process.exit(2); })"';

  const reg = parse(await client.callTool({
    name: 'register_task_contract',
    arguments: {
      taskId: 'md54-live',
      projectDir: dir,
      scope: 'Live run_gate_check operation marker integration',
      mandatoryRequirements: ['REQ-MD54'],
      gates: [{
        gateId: 'g-sync',
        title: 'Sync Gate',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: cmd,
        verificationScope: { inputs: ['src/sync.mjs'] },
      }],
    },
  }));

  // MD54-01 (C54-IR-001, C54-IR-002): Actual live MCP run_gate_check writes STARTED + COMPLETED linked to receiptId
  const execRes = parse(await client.callTool({
    name: 'run_gate_check',
    arguments: { projectDir: dir, preset: 'hexagon', stepNumber: 1, command: cmd, taskId: 'md54-live', gateId: 'g-sync' },
  }));
  assert.equal(execRes.exitCode, 0);

  const receiptsFile = path.join(dir, '.vibegraph', 'contracts', 'md54-live.receipts.jsonl');
  const receipts = fs.readFileSync(receiptsFile, 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
  assert.equal(receipts.length, 1);
  const actualReceiptId = receipts[0].receiptId;
  assert.ok(actualReceiptId, 'persisted receipt must have receiptId');

  const opsFile = path.join(dir, '.vibegraph', 'contracts', 'md54-live.ops.jsonl');
  assert.ok(fs.existsSync(opsFile), 'run_gate_check must persist .ops.jsonl');
  const ops = fs.readFileSync(opsFile, 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
  assert.equal(ops.length, 2);
  assert.equal(ops[0].state, 'STARTED');
  assert.equal(ops[1].state, 'COMPLETED');
  assert.equal(ops[0].operationId, ops[1].operationId);
  assert.equal(ops[0].contractHash, reg.contractHash);
  assert.equal(ops[1].receiptId, actualReceiptId);

  const val1 = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'md54-live' } }));
  assert.equal(val1.completionStatus, 'VERIFIED_COMPLETE');
  checks.push({ id: 'MD54-01_live_run_gate_check_writes_linked_ops_markers', pass: true, operationId: ops[0].operationId, receiptId: actualReceiptId });

  // MD54-02 (C54-IR-006): Intermediate corruption between valid operation records fails closed
  const origOps = fs.readFileSync(opsFile, 'utf8');
  const lines = origOps.trim().split(/\r?\n/);
  fs.writeFileSync(opsFile, `${lines[0]}\n{INTERMEDIATE_CORRUPT_LINE\n${lines[1]}\n`, 'utf8');
  const valCorrupt = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'md54-live' } }));
  assert.equal(valCorrupt.completionStatus, 'FAILED');
  assert.equal(valCorrupt.gateStates['g-sync'].errorCode, 'CORRUPT_OPERATION_LOG');
  assert.ok(fs.readFileSync(opsFile, 'utf8').includes('{INTERMEDIATE_CORRUPT_LINE'));
  checks.push({ id: 'MD54-02_intermediate_ops_corruption_fails_closed', pass: true, errorCode: valCorrupt.gateStates['g-sync'].errorCode });
} finally {
  await client.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

const report = {
  suite: 'VG-S54-MD-EXECUTION-INTEGRATION',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  mcpIndexSha256: sha256File(path.resolve('mcp-server/dist/index.js')),
  enforcementModuleSha256: sha256File(path.resolve('mcp-server/dist/enforcement.js')),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.4-milestone-d/MD54_EXECUTION_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
