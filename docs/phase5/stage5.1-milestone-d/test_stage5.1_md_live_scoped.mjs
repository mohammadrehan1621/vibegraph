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

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s51-md-live-'));
const transport = new StdioClientTransport({ command: 'node', args: [path.resolve('mcp-server/dist/index.js')] });
const client = new Client({ name: 's51-md-live-scoped', version: '1.0.0' }, { capabilities: {} });

try {
  // 3-level local dependency fixture with real executable functional check
  write(dir, 'package.json', '{"name":"md-live-scoped","type":"module"}\n');
  write(dir, 'src/codec/codec.mjs', 'export function encode(s) { return String(s).length; }\n');
  write(dir, 'src/shared/hash.mjs', 'import { encode } from "../codec/codec.mjs";\nexport function digest(s) { return encode(s); }\n');
  write(dir, 'src/core/sync.mjs', 'import { digest } from "../shared/hash.mjs";\nexport function sync(x) { return digest(x); }\n');
  write(dir, 'docs/NOTES.md', '# Initial\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);

  await client.connect(transport);
  const parse = (r) => JSON.parse(r.content[0].text);
  const cmd = 'node -e "import(\'./src/core/sync.mjs\').then(m => { if (m.sync(\'abcd\') !== 4) process.exit(2); })"';

  // 1. Register contract WITH verificationScope over live MCP stdio
  const reg = parse(await client.callTool({
    name: 'register_task_contract',
    arguments: {
      taskId: 'md-scoped-task',
      projectDir: dir,
      scope: 'Live scoped MCP lifecycle verification',
      mandatoryRequirements: ['REQ-MD-01'],
      gates: [{
        gateId: 'g-sync',
        title: 'Sync Functional Gate',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: cmd,
        verificationScope: { inputs: ['src/core/sync.mjs'] },
      }],
    },
  }));
  assert.deepEqual(reg.gates[0].verificationScope, { inputs: ['src/core/sync.mjs'] }, 'MCP schema must preserve verificationScope');

  // 2. Execute gate via live MCP run_gate_check
  const run1 = parse(await client.callTool({
    name: 'run_gate_check',
    arguments: { projectDir: dir, preset: 'hexagon', stepNumber: 1, command: cmd, taskId: 'md-scoped-task', gateId: 'g-sync' },
  }));
  assert.equal(run1.exitCode, 0);

  // 3. Initial state must be PASS / SCOPED_VERIFIED
  const state1 = parse(await client.callTool({ name: 'get_task_state', arguments: { projectDir: dir, taskId: 'md-scoped-task' } }));
  assert.equal(state1.gateStates['g-sync'].status, 'PASS');
  assert.equal(state1.gateStates['g-sync'].scopeMode, 'SCOPED_VERIFIED');

  // 4. Unrelated docs edit -> PASS / SCOPED_VERIFIED preserved!
  write(dir, 'docs/NOTES.md', '# Updated unrelated doc\n');
  const valUnrelated = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'md-scoped-task' } }));
  assert.equal(valUnrelated.completionStatus, 'VERIFIED_COMPLETE');
  assert.equal(valUnrelated.gateStates['g-sync'].status, 'PASS');
  assert.equal(valUnrelated.gateStates['g-sync'].scopeMode, 'SCOPED_VERIFIED');

  // 5. Level-3 transitive dependency edit -> STALE / INCOMPLETE!
  write(dir, 'src/codec/codec.mjs', 'export function encode(s) { return String(s).length + 99; }\n');
  const valTransitive = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'md-scoped-task' } }));
  assert.equal(valTransitive.completionStatus, 'INCOMPLETE');
  assert.equal(valTransitive.gateStates['g-sync'].status, 'STALE');
  assert.equal(valTransitive.gateStates['g-sync'].scopeMode, 'SCOPED_VERIFIED');

  // 6. Dynamic import in transitive dependency -> conservative WHOLE_PROJECT_FALLBACK!
  write(dir, 'src/codec/codec.mjs', 'export async function encode(s) { return import("./dyn.mjs"); }\n');
  const valDynamic = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'md-scoped-task' } }));
  assert.equal(valDynamic.completionStatus, 'INCOMPLETE');
  assert.equal(valDynamic.gateStates['g-sync'].status, 'STALE');
  assert.equal(valDynamic.gateStates['g-sync'].scopeMode, 'WHOLE_PROJECT_FALLBACK');

  const report = {
    suite: 'VG-S51-MD-LIVE-SCOPED-MCP',
    executedAt: new Date().toISOString(),
    nodeVersion: process.version,
    gitHead: run('git rev-parse HEAD', process.cwd()),
    enforcementModuleSha256: sha256File(path.resolve('mcp-server/dist/enforcement.js')),
    mcpIndexSha256: sha256File(path.resolve('mcp-server/dist/index.js')),
    contractPreservedVerificationScope: true,
    initialStatus: 'VERIFIED_COMPLETE',
    initialScopeMode: state1.gateStates['g-sync'].scopeMode,
    afterUnrelatedDocStatus: valUnrelated.completionStatus,
    afterUnrelatedDocScopeMode: valUnrelated.gateStates['g-sync'].scopeMode,
    afterLevel3DepStatus: valTransitive.completionStatus,
    afterLevel3DepGateStatus: valTransitive.gateStates['g-sync'].status,
    afterDynamicImportScopeMode: valDynamic.gateStates['g-sync'].scopeMode,
    afterDynamicImportReason: valDynamic.gateStates['g-sync'].scopeFallbackReason,
    ok: true,
  };
  console.log(JSON.stringify(report, null, 2));
  fs.writeFileSync('docs/phase5/stage5.1-milestone-d/MD_LIVE_SCOPED_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
} finally {
  await client.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
