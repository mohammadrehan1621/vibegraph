import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '../../../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../../../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import {
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
  beginVerificationOperation,
  completeVerificationOperation,
} from '../../../mcp-server/dist/enforcement.js';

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

const enfUrl = pathToFileURL(path.resolve('mcp-server/dist/enforcement.js')).href;
function inspectInChild(projectDir, taskId) {
  const code = `import { validateTaskCompletion } from ${JSON.stringify(enfUrl)}; console.log(JSON.stringify(validateTaskCompletion(process.argv[1], process.argv[2])));`;
  return JSON.parse(execFileSync('node', ['--input-type=module', '-e', code, projectDir, taskId], { encoding: 'utf8' }).trim());
}
function readCounter(counterFile) {
  if (!fs.existsSync(counterFile)) return 0;
  return fs.readFileSync(counterFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).length;
}

const checks = [];

// FR54-01: Live MCP run_gate_check interrupted via closing/killing actual MCP server transport
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-fr-mcp-'));
  const transport = new StdioClientTransport({ command: 'node', args: [path.resolve('mcp-server/dist/index.js')] });
  const client = new Client({ name: 's54-fr-live-kill', version: '1.0.0' }, { capabilities: {} });
  try {
    write(dir, 'package.json', '{"name":"s54-fr","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    await client.connect(transport);
    const parse = (r) => JSON.parse(r.content[0].text);
    const counterFile = path.join(dir, 'exec-counter.log');
    const cmd = 'node -e "import(\'node:fs\').then(fs => { fs.appendFileSync(\'exec-counter.log\', \'run\\n\'); setTimeout(() => process.exit(0), 60000); })"';

    parse(await client.callTool({
      name: 'register_task_contract',
      arguments: {
        taskId: 'fr54-live',
        projectDir: dir,
        scope: 'Live MCP run_gate_check interruption test',
        mandatoryRequirements: ['REQ-FR54'],
        gates: [{ gateId: 'g-slow', title: 'Slow Gate', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd }],
      },
    }));

    // Start live MCP run_gate_check without awaiting completion
    const pendingCall = client.callTool({
      name: 'run_gate_check',
      arguments: { projectDir: dir, preset: 'hexagon', stepNumber: 1, command: cmd, taskId: 'fr54-live', gateId: 'g-slow', timeoutMs: 65000 },
    });
    pendingCall.catch(() => {});

    // Wait up to 8s for actual MCP-spawned command to record 1 run
    let countBeforeKill = 0;
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 100));
      countBeforeKill = readCounter(counterFile);
      if (countBeforeKill >= 1) break;
    }
    assert.equal(countBeforeKill, 1, 'Live MCP run_gate_check must start command exactly once');

    // Close/terminate the actual MCP server process mid-execution
    await transport.close();

    // Independent process recovers state
    const recovered = inspectInChild(dir, 'fr54-live');
    assert.equal(recovered.completionStatus, 'INCOMPLETE');
    assert.equal(recovered.gateStates['g-slow'].status, 'INTERRUPTED');

    const countAfterRecovery = readCounter(counterFile);
    assert.equal(countAfterRecovery, 1, 'Recovery must NOT replay command');

    // Negative control: verify counter assertion actually detects unexpected execution
    fs.appendFileSync(counterFile, 'unexpected-replay\n', 'utf8');
    const negDetected = readCounter(counterFile) !== 1;
    assert.equal(negDetected, true);

    checks.push({
      id: 'FR54-01_live_mcp_interruption_and_negative_replay_control',
      pass: true,
      countBeforeKill,
      countAfterRecovery,
      negativeControlDetectedUnexpectedRun: negDetected,
      recoveredStatus: recovered.gateStates['g-slow'].status,
    });
  } finally {
    try { await transport.close(); } catch {}
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  }
}

// FR54-02: Closing an operation with an existing receipt from a DIFFERENT gitCommit stays INTERRUPTED
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-fr-corr-'));
  try {
    write(dir, 'package.json', '{"name":"s54-fr-corr","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "c1"', dir);

    registerTaskContract({
      taskId: 'fr54-corr',
      projectDir: dir,
      scope: 'Receipt correspondence check',
      mandatoryRequirements: ['REQ-FR54-CORR'],
      gates: [{ gateId: 'g-sync', title: 'Sync', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node -e "process.exit(0)"' }],
    });

    // Receipt recorded at commit c1
    const oldReceipt = recordExecutionReceipt(dir, {
      taskId: 'fr54-corr',
      gateId: 'g-sync',
      command: 'node -e "process.exit(0)"',
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });

    // Advance to commit c2
    write(dir, 'src/sync.mjs', 'export const sync = () => 2;\n');
    run('git add src/sync.mjs', dir);
    run('git commit -m "c2"', dir);

    // Begin operation at c2, then attempt to close using old c1 receiptId
    const op = beginVerificationOperation(dir, { taskId: 'fr54-corr', gateId: 'g-sync' });
    completeVerificationOperation(dir, {
      taskId: 'fr54-corr',
      gateId: 'g-sync',
      operationId: op.operationId,
      contractHash: op.contractHash,
      receiptId: oldReceipt.receiptId,
    });

    const res = inspectInChild(dir, 'fr54-corr');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates['g-sync'].status, 'INTERRUPTED');
    assert.equal(res.gateStates['g-sync'].previousReceiptId, oldReceipt.receiptId);

    checks.push({
      id: 'FR54-02_mismatched_git_commit_receipt_cannot_close_operation',
      pass: true,
      afterMismatchedCloseStatus: res.gateStates['g-sync'].status,
      previousReceiptIdPreserved: true,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const report = {
  suite: 'VG-S54-FINAL-RECONCILIATION',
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
fs.writeFileSync('docs/phase5/stage5.4-final-reconciliation/FR54_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
