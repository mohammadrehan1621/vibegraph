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
  computeTaskState,
  validateTaskCompletion,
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
function inspectInChildProcess(projectDir, taskId) {
  const code = `
    import { validateTaskCompletion } from ${JSON.stringify(enfUrl)};
    console.log(JSON.stringify(validateTaskCompletion(process.argv[1], process.argv[2])));
  `;
  const out = execFileSync('node', ['--input-type=module', '-e', code, projectDir, taskId], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out.trim());
}

function makeFixture({ withReceipt = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-mb-'));
  write(dir, 'package.json', '{"name":"s54-mb-sim","type":"module"}\n');
  write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
  write(dir, 'docs/NOTES.md', '# Init\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);

  const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 1) process.exit(2); })"';
  registerTaskContract({
    taskId: 's54-mb-task',
    projectDir: dir,
    scope: 'Stage 5.4 Milestone B continuity fixture',
    mandatoryRequirements: ['REQ-S54-MB'],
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
  if (withReceipt) {
    run(cmd, dir);
    recordExecutionReceipt(dir, {
      taskId: 's54-mb-task',
      gateId: 'g-sync',
      command: cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });
  }
  return { dir, cmd };
}

const checks = [];

// MB54-01 (A54-IR-001): Genuine cross-process restart recovery & revalidation
{
  const f = makeFixture({ withReceipt: true });
  try {
    const child1 = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(child1.completionStatus, 'VERIFIED_COMPLETE');
    assert.equal(child1.gateStates['g-sync'].status, 'PASS');

    // Unrelated docs change across process restart preserves scoped PASS
    write(f.dir, 'docs/NOTES.md', '# Typo fix\n');
    const child2 = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(child2.completionStatus, 'VERIFIED_COMPLETE');
    assert.equal(child2.gateStates['g-sync'].scopeMode, 'SCOPED_VERIFIED');

    // Relevant source change across process restart invalidates to STALE
    write(f.dir, 'src/sync.mjs', 'export const sync = () => 99;\n');
    const child3 = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(child3.completionStatus, 'INCOMPLETE');
    assert.equal(child3.gateStates['g-sync'].status, 'STALE');

    checks.push({ id: 'MB54-01_cross_process_restart_and_revalidation', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MB54-02 (A54-IR-003): Malformed final receipt line fails closed with CORRUPT_RECEIPT (older valid receipt does NOT mask it)
{
  const f = makeFixture({ withReceipt: true });
  try {
    const rPath = path.join(f.dir, '.vibegraph', 'contracts', 's54-mb-task.receipts.jsonl');
    fs.appendFileSync(rPath, '{TRUNCATED_LINE\n', 'utf8');
    const res = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(res.completionStatus, 'FAILED');
    assert.equal(res.gateStates['g-sync'].errorCode, 'CORRUPT_RECEIPT');
    assert.equal(res.gateStates['g-sync'].corruptionDetected, true);
    assert.equal(res.gateStates['g-sync'].corruptLineCount, 1);
    // Original corrupted file preserved
    assert.ok(fs.readFileSync(rPath, 'utf8').includes('{TRUNCATED_LINE'));
    checks.push({ id: 'MB54-02_corrupt_final_line_fails_closed', pass: true, errorCode: res.gateStates['g-sync'].errorCode });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MB54-03 (A54-IR-003): Structurally invalid receipt record (missing receiptHash) fails closed
{
  const f = makeFixture({ withReceipt: false });
  try {
    const rPath = path.join(f.dir, '.vibegraph', 'contracts', 's54-mb-task.receipts.jsonl');
    fs.writeFileSync(rPath, JSON.stringify({ gateId: 'g-sync', status: 'PASS' }) + '\n', 'utf8');
    const res = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(res.completionStatus, 'FAILED');
    assert.equal(res.gateStates['g-sync'].errorCode, 'CORRUPT_RECEIPT');
    checks.push({ id: 'MB54-03_structurally_invalid_receipt_fails_closed', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MB54-04 (A54-IR-002): Interrupted verification operation distinguished from NOT_TESTED
{
  const f = makeFixture({ withReceipt: false });
  try {
    const before = computeTaskState(f.dir, 's54-mb-task');
    assert.equal(before.gateStates['g-sync'].status, 'NOT_TESTED');

    const op = beginVerificationOperation(f.dir, { taskId: 's54-mb-task', gateId: 'g-sync' });
    const afterChild = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(afterChild.completionStatus, 'INCOMPLETE');
    assert.equal(afterChild.gateStates['g-sync'].status, 'INTERRUPTED');
    assert.equal(afterChild.gateStates['g-sync'].operationId, op.operationId);

    // COMPLETED marker alone without a receipt MUST NOT establish PASS
    completeVerificationOperation(f.dir, { taskId: 's54-mb-task', gateId: 'g-sync', operationId: op.operationId });
    const afterCompleteMarker = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.equal(afterCompleteMarker.completionStatus, 'INCOMPLETE');
    assert.equal(afterCompleteMarker.gateStates['g-sync'].status, 'NOT_TESTED');

    checks.push({ id: 'MB54-04_interrupted_operation_distinguished_from_not_tested', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// MB54-05: Repeated recovery is idempotent
{
  const f = makeFixture({ withReceipt: true });
  try {
    const r1 = inspectInChildProcess(f.dir, 's54-mb-task');
    const r2 = inspectInChildProcess(f.dir, 's54-mb-task');
    assert.deepEqual(r1, r2);
    checks.push({ id: 'MB54-05_repeated_recovery_idempotent', pass: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

const enfPath = path.resolve('mcp-server/dist/enforcement.js');
const report = {
  suite: 'VG-S54-MB-OPERATIONAL-CONTINUITY',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  enforcementModuleSha256: sha256File(enfPath),
  scriptSha256: sha256File(path.resolve('docs/phase5/stage5.4-milestone-b/test_stage5.4_mb_continuity.mjs')),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.4-milestone-b/MB54_CONTINUITY_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
