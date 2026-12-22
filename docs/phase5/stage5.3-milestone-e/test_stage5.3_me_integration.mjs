import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildDependencyGraph } from '../../../mcp-server/dist/dependency-graph.js';
import {
  buildVerificationPlan,
  buildVerificationPlanFromTaskState,
  isPlanCurrent,
} from '../../../mcp-server/dist/verification-planner.js';
import {
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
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

const checks = [];

// ME53-01 (D53-IR-002): Missing receiptId under STAGE_5_1_AUTHORITATIVE forces CONSERVATIVE_FALLBACK
{
  const graph = buildDependencyGraph({
    nodes: [{ id: 'g-sync', kind: 'verification_gate' }],
    edges: [],
  });
  const plan = buildVerificationPlan({
    obligations: [{ gateId: 'g-sync', mandatory: true }],
    evidenceStates: { 'g-sync': 'PASS' },
    receiptIds: { 'g-sync': null },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
  });
  assert.equal(plan.items[0].action, 'CONSERVATIVE_FALLBACK');
  assert.equal(plan.items[0].reason, 'missing_receipt_id_for_authoritative_preservation');
  checks.push({ id: 'ME53-01_missing_receipt_id_forces_conservative_fallback', pass: true, reason: plan.items[0].reason });
}

// ME53-02 (D53-IR-001 & D53-IR-002): End-to-end authoritative buildVerificationPlanFromTaskState
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s53-me-auth-'));
  try {
    write(dir, 'package.json', '{"name":"s53-me","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const sync = () => 7;\n');
    write(dir, 'docs/NOTES.md', '# Init\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 7) process.exit(2); })"';
    registerTaskContract({
      taskId: 'me53-auth-task',
      projectDir: dir,
      scope: 'Authoritative planner integration',
      mandatoryRequirements: ['REQ-ME53'],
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
    const graph = buildDependencyGraph({
      nodes: [
        { id: 'g-sync', kind: 'verification_gate' },
        { id: 'file:src/sync.mjs', kind: 'source_file' },
        { id: 'file:docs/NOTES.md', kind: 'documentation' },
      ],
      edges: [{ from: 'g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' }],
    });

    // 1. Initial valid execution & authoritative plan -> PRESERVE_EXISTING_EVIDENCE
    run(cmd, dir);
    recordExecutionReceipt(dir, {
      taskId: 'me53-auth-task',
      gateId: 'g-sync',
      command: cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });
    const p1 = buildVerificationPlanFromTaskState({
      projectDir: dir,
      taskId: 'me53-auth-task',
      graph,
      changedNodes: ['file:docs/NOTES.md'],
    });
    assert.equal(p1.bound, true);
    assert.equal(p1.evidenceAuthority, 'STAGE_5_1_AUTHORITATIVE');
    assert.equal(p1.items[0].action, 'PRESERVE_EXISTING_EVIDENCE');

    // 2. Receipt replacement (same PASS status, new receiptId) -> invalidates plan currency
    recordExecutionReceipt(dir, {
      taskId: 'me53-auth-task',
      gateId: 'g-sync',
      command: cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });
    const p2 = buildVerificationPlanFromTaskState({
      projectDir: dir,
      taskId: 'me53-auth-task',
      graph,
      changedNodes: ['file:docs/NOTES.md'],
    });
    assert.notEqual(p1.evidenceStateDigest, p2.evidenceStateDigest);
    assert.equal(isPlanCurrent(p1, {
      graphDigest: p2.graphDigest,
      contractHash: p2.contractHash,
      engineeringStateDigest: p2.engineeringStateDigest,
      evidenceStateDigest: p2.evidenceStateDigest,
      obligationDigest: p2.obligationDigest,
      changeSetDigest: p2.changeSetDigest,
    }), false);

    // 3. Source mutation -> authoritative STALE -> TARGETED_REQUALIFICATION
    write(dir, 'src/sync.mjs', 'export const sync = () => 999;\n');
    const p3 = buildVerificationPlanFromTaskState({
      projectDir: dir,
      taskId: 'me53-auth-task',
      graph,
      changedNodes: ['file:docs/NOTES.md'],
    });
    assert.equal(p3.items[0].evidenceState, 'STALE');
    assert.equal(p3.items[0].action, 'TARGETED_REQUALIFICATION');

    checks.push({
      id: 'ME53-02_authoritative_integration_lifecycle',
      pass: true,
      initialAction: p1.items[0].action,
      receiptReplacementInvalidated: true,
      staleAction: p3.items[0].action,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const plannerPath = path.resolve('mcp-server/dist/verification-planner.js');
const report = {
  suite: 'VG-S53-ME-TRUSTED-INTEGRATION',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  plannerModuleSha256: sha256File(plannerPath),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.3-milestone-e/ME53_INTEGRATION_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
