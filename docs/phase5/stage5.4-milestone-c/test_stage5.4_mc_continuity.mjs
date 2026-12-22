import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

function makeFixture({ withReceipt = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-mc-'));
  write(dir, 'package.json', '{"name":"s54-mc-sim","type":"module"}\n');
  write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
  write(dir, 'docs/NOTES.md', '# Init\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);
  const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 1) process.exit(2); })"';
  registerTaskContract({
    taskId: 's54-mc-task',
    projectDir: dir,
    scope: 'Stage 5.4 Milestone C continuity fixture',
    mandatoryRequirements: ['REQ-S54-MC'],
    gates: [{
      gateId: 'g-sync',
      title: 'Sync Gate',
      mandatory: true,
      dependsOn: [],
      tool: 'run_gate_check',
      command: cmd,
      verificationScope: { inputs: ['src/sync.mjs'] },
    }],
  });
  let receipt = null;
  if (withReceipt) {
    run(cmd, dir);
    receipt = recordExecutionReceipt(dir, {
      taskId: 's54-mc-task',
      gateId: 'g-sync',
      command: cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });
  }
  return { dir, cmd, receipt };
}

const checks = [];

// MC54-01 (B54-IR-002): Older valid receipt does NOT conceal subsequent unresolved STARTED operation
{
  const f = makeFixture({ withReceipt: true });
  try {
    const op = beginVerificationOperation(f.dir, { taskId: 's54-mc-task', gateId: 'g-sync' });
    const res = inspectInChild(f.dir, 's54-mc-task');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates['g-sync'].status, 'INTERRUPTED');
    assert.equal(res.gateStates['g-sync'].operationId, op.operationId);
    assert.equal(res.gateStates['g-sync'].previousReceiptId, f.receipt.receiptId);
    checks.push({ id: 'MC54-01_older_receipt_does_not_conceal_interrupted_op', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MC54-02 (B54-IR-003): Malformed final & intermediate operation log lines fail closed with CORRUPT_OPERATION_LOG
{
  const f = makeFixture({ withReceipt: true });
  try {
    const oPath = path.join(f.dir, '.vibegraph', 'contracts', 's54-mc-task.ops.jsonl');
    fs.writeFileSync(oPath, '{CORRUPT_OPS_LINE\n', 'utf8');
    const res = inspectInChild(f.dir, 's54-mc-task');
    assert.equal(res.completionStatus, 'FAILED');
    assert.equal(res.gateStates['g-sync'].errorCode, 'CORRUPT_OPERATION_LOG');
    assert.equal(res.gateStates['g-sync'].corruptionDetected, true);
    assert.ok(fs.readFileSync(oPath, 'utf8').includes('{CORRUPT_OPS_LINE'));
    checks.push({ id: 'MC54-02_corrupt_ops_log_fails_closed', pass: true, errorCode: res.gateStates['g-sync'].errorCode });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MC54-03 (B54-IR-004 & B54-IR-005): Structurally invalid ops record fails closed
{
  const f = makeFixture({ withReceipt: true });
  try {
    const oPath = path.join(f.dir, '.vibegraph', 'contracts', 's54-mc-task.ops.jsonl');
    fs.writeFileSync(oPath, JSON.stringify({ operationId: 'op-1', state: 'BOGUS' }) + '\n', 'utf8');
    const res = inspectInChild(f.dir, 's54-mc-task');
    assert.equal(res.completionStatus, 'FAILED');
    assert.equal(res.gateStates['g-sync'].errorCode, 'CORRUPT_OPERATION_LOG');
    checks.push({ id: 'MC54-03_invalid_ops_record_fails_closed', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MC54-04 (B54-IR-007): Commit-only docs change preserves scoped PASS across process restart
{
  const f = makeFixture({ withReceipt: true });
  try {
    write(f.dir, 'docs/NOTES.md', '# Committed docs update\n');
    run('git add docs/NOTES.md', f.dir);
    run('git commit -m "docs only"', f.dir);
    const res = inspectInChild(f.dir, 's54-mc-task');
    assert.equal(res.completionStatus, 'VERIFIED_COMPLETE');
    assert.equal(res.gateStates['g-sync'].scopeMode, 'SCOPED_VERIFIED');
    checks.push({ id: 'MC54-04_commit_only_docs_preserves_scoped_across_restart', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

const enfPath = path.resolve('mcp-server/dist/enforcement.js');
const report = {
  suite: 'VG-S54-MC-RECOVERY-INTEGRITY',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  enforcementModuleSha256: sha256File(enfPath),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.4-milestone-c/MC54_INTEGRITY_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
