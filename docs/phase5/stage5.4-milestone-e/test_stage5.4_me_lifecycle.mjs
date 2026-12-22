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
} from '../../../mcp-server/dist/enforcement.js';
import { buildDependencyGraph } from '../../../mcp-server/dist/dependency-graph.js';
import {
  buildVerificationPlanFromTaskState,
  isPlanCurrent,
} from '../../../mcp-server/dist/verification-planner.js';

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
const depUrl = pathToFileURL(path.resolve('mcp-server/dist/dependency-graph.js')).href;
const planUrl = pathToFileURL(path.resolve('mcp-server/dist/verification-planner.js')).href;

function inspectInChild(projectDir, taskId) {
  const code = `import { validateTaskCompletion } from ${JSON.stringify(enfUrl)}; console.log(JSON.stringify(validateTaskCompletion(process.argv[1], process.argv[2])));`;
  return JSON.parse(execFileSync('node', ['--input-type=module', '-e', code, projectDir, taskId], { encoding: 'utf8' }).trim());
}

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-me-'));
  write(dir, 'package.json', '{"name":"s54-me","type":"module"}\n');
  write(dir, 'src/sync.mjs', 'export const sync = () => 10;\n');
  write(dir, 'docs/NOTES.md', '# Init\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);
  const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 10) process.exit(2); })"';
  registerTaskContract({
    taskId: 'me54-task',
    projectDir: dir,
    scope: 'Stage 5.4 Milestone E lifecycle qualification',
    mandatoryRequirements: ['REQ-ME54'],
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
  return { dir, cmd };
}

const checks = [];

// ME54-01 (D54-IR-001): Simulated interruption before receipt persistence, recovered by independent process (no auto-replay)
{
  const f = makeFixture();
  try {
    const markerFile = path.join(f.dir, 'replay-check.txt');
    const op = beginVerificationOperation(f.dir, { taskId: 'me54-task', gateId: 'g-sync' });
    // Independent process checks state — must see INTERRUPTED and must NOT auto-replay
    const res = inspectInChild(f.dir, 'me54-task');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates['g-sync'].status, 'INTERRUPTED');
    assert.equal(res.gateStates['g-sync'].operationId, op.operationId);
    assert.equal(fs.existsSync(markerFile), false);
    checks.push({ id: 'ME54-01_interrupted_before_receipt_no_auto_replay', pass: true, operationId: op.operationId });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// ME54-02 (D54-IR-001 & D54-IR-003): Interruption after receipt persistence but before operation closure
{
  const f = makeFixture();
  try {
    const op = beginVerificationOperation(f.dir, { taskId: 'me54-task', gateId: 'g-sync' });
    run(f.cmd, f.dir);
    const receipt = recordExecutionReceipt(f.dir, {
      taskId: 'me54-task',
      gateId: 'g-sync',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    // Intentionally omit completeVerificationOperation() to simulate crash before closure
    const res = inspectInChild(f.dir, 'me54-task');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates['g-sync'].status, 'INTERRUPTED');
    assert.equal(res.gateStates['g-sync'].operationId, op.operationId);
    assert.equal(res.gateStates['g-sync'].previousReceiptId, receipt.receiptId);
    checks.push({ id: 'ME54-02_interrupted_after_receipt_before_closure', pass: true, operationId: op.operationId, previousReceiptId: receipt.receiptId });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// ME54-03 (D54-IR-005): Genuine cross-process reconstruction of dependency graph identity & adaptive plan freshness
{
  const f = makeFixture();
  try {
    run(f.cmd, f.dir);
    recordExecutionReceipt(f.dir, {
      taskId: 'me54-task',
      gateId: 'g-sync',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    const graph = buildDependencyGraph({
      nodes: [
        { id: 'g-sync', kind: 'verification_gate' },
        { id: 'file:src/sync.mjs', kind: 'source_file' },
        { id: 'file:docs/NOTES.md', kind: 'documentation' },
      ],
      edges: [{ from: 'g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' }],
    });
    const pParent = buildVerificationPlanFromTaskState({ projectDir: f.dir, taskId: 'me54-task', graph, changedNodes: [] });

    const childCode = `
      import { buildDependencyGraph } from ${JSON.stringify(depUrl)};
      import { buildVerificationPlanFromTaskState } from ${JSON.stringify(planUrl)};
      const g = buildDependencyGraph({
        nodes: [
          { id: 'file:docs/NOTES.md', kind: 'documentation' },
          { id: 'file:src/sync.mjs', kind: 'source_file' },
          { id: 'g-sync', kind: 'verification_gate' },
        ],
        edges: [{ from: 'g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' }],
      });
      const p = buildVerificationPlanFromTaskState({ projectDir: process.argv[1], taskId: 'me54-task', graph: g, changedNodes: [] });
      console.log(JSON.stringify({ graphDigest: g.graphDigest, planDigest: p.planDigest, evidenceStateDigest: p.evidenceStateDigest, obligationDigest: p.obligationDigest, changeSetDigest: p.changeSetDigest, contractHash: p.contractHash, engineeringStateDigest: p.engineeringStateDigest }));
    `;
    const childOut = JSON.parse(execFileSync('node', ['--input-type=module', '-e', childCode, f.dir], { encoding: 'utf8' }).trim());
    assert.equal(childOut.graphDigest, graph.graphDigest);
    assert.equal(childOut.planDigest, pParent.planDigest);
    assert.equal(isPlanCurrent(pParent, childOut), true);
    checks.push({ id: 'ME54-03_cross_process_graph_and_plan_reconstruction', pass: true, graphDigestMatch: true, planDigestMatch: true });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

const report = {
  suite: 'VG-S54-ME-FINAL-LIFECYCLE',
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
fs.writeFileSync('docs/phase5/stage5.4-milestone-e/ME54_LIFECYCLE_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
