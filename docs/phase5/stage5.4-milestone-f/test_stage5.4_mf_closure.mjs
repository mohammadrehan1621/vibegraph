import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  registerTaskContract,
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

const checks = [];

// MF54-01 (E54-IR-001 & E54-IR-002): Real child-process kill mid-execution with observable exec-counter.log
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-mf-kill-'));
  try {
    write(dir, 'package.json', '{"name":"s54-mf-kill","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    const counterFile = path.join(dir, 'exec-counter.log');
    const cmd = 'node -e "import(\'node:fs\').then(fs => { fs.appendFileSync(\'exec-counter.log\', \'run\\n\'); setTimeout(() => process.exit(0), 60000); })"';
    registerTaskContract({
      taskId: 'mf54-kill',
      projectDir: dir,
      scope: 'Real process kill interruption test',
      mandatoryRequirements: ['REQ-MF54-KILL'],
      gates: [{ gateId: 'g-slow', title: 'Slow Gate', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd }],
    });

    // Spawn a real child process that begins the operation and starts executing cmd
    const workerCode = `
      import { spawn } from 'node:child_process';
      import { beginVerificationOperation } from ${JSON.stringify(enfUrl)};
      beginVerificationOperation(process.argv[1], { taskId: 'mf54-kill', gateId: 'g-slow' });
      const sub = spawn('node', ['-e', "import('node:fs').then(fs => { fs.appendFileSync('exec-counter.log', 'run\\\\n'); setTimeout(() => process.exit(0), 60000); })"], { cwd: process.argv[1], stdio: 'ignore' });
      setInterval(() => {}, 1000);
    `;
    const worker = spawn('node', ['--input-type=module', '-e', workerCode, dir], { stdio: 'ignore' });

    // Wait up to 5s for exec-counter.log to appear with 1 run
    let countBeforeKill = 0;
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (fs.existsSync(counterFile)) {
        countBeforeKill = fs.readFileSync(counterFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).length;
        if (countBeforeKill >= 1) break;
      }
    }
    assert.equal(countBeforeKill, 1, 'Expected verification command to execute exactly once before kill');

    // Kill the running verification worker process mid-execution
    worker.kill('SIGKILL');
    await new Promise((r) => worker.once('exit', r));

    // Independent process recovers and inspects state
    const recovered = inspectInChild(dir, 'mf54-kill');
    assert.equal(recovered.completionStatus, 'INCOMPLETE');
    assert.equal(recovered.gateStates['g-slow'].status, 'INTERRUPTED');

    const countAfterRecovery = fs.readFileSync(counterFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).length;
    assert.equal(countAfterRecovery, 1, 'Recovery must NOT replay interrupted command');

    checks.push({
      id: 'MF54-01_real_process_kill_and_observable_no_replay',
      pass: true,
      countBeforeKill,
      countAfterRecovery,
      recoveredStatus: recovered.gateStates['g-slow'].status,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// MF54-02 (E54-IR-003 & E54-IR-004): STARTED binds gitCommit/gitDirty; COMPLETED without valid receiptId stays INTERRUPTED
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-mf-corr-'));
  try {
    write(dir, 'package.json', '{"name":"s54-mf-corr","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    registerTaskContract({
      taskId: 'mf54-corr',
      projectDir: dir,
      scope: 'Lifecycle correspondence check',
      mandatoryRequirements: ['REQ-MF54-CORR'],
      gates: [{ gateId: 'g-sync', title: 'Sync', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node -e "process.exit(0)"' }],
    });

    const op = beginVerificationOperation(dir, { taskId: 'mf54-corr', gateId: 'g-sync' });
    assert.ok(typeof op.gitCommit === 'string' && op.gitCommit.length > 0, 'STARTED must bind gitCommit');
    assert.equal(op.gitDirty, false);

    // Close with nonexistent receiptId -> must remain INTERRUPTED (never silently erase unresolved history)
    completeVerificationOperation(dir, {
      taskId: 'mf54-corr',
      gateId: 'g-sync',
      operationId: op.operationId,
      contractHash: op.contractHash,
      receiptId: 'nonexistent-receipt-id',
    });
    const res = inspectInChild(dir, 'mf54-corr');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates['g-sync'].status, 'INTERRUPTED');
    assert.equal(res.gateStates['g-sync'].operationId, op.operationId);

    checks.push({
      id: 'MF54-02_git_state_bound_and_orphan_completed_stays_interrupted',
      pass: true,
      gitCommitBound: op.gitCommit,
      afterOrphanCloseStatus: res.gateStates['g-sync'].status,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const report = {
  suite: 'VG-S54-MF-CORRECTIVE-CLOSURE',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  enforcementModuleSha256: sha256File(path.resolve('mcp-server/dist/enforcement.js')),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.4-milestone-f/MF54_CLOSURE_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
