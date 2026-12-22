import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildDependencyGraph } from '../../../mcp-server/dist/dependency-graph.js';
import { buildVerificationPlan, isPlanCurrent } from '../../../mcp-server/dist/verification-planner.js';
import {
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
  computeTaskState,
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

const VALID_ACTIONS = new Set([
  'PRESERVE_EXISTING_EVIDENCE',
  'TARGETED_REQUALIFICATION',
  'ADDITIONAL_VERIFICATION',
  'CONSERVATIVE_FALLBACK',
]);

function evaluatePlanAgainstOracle(plan, expectedMustExecuteIds, expectedAllMandatoryIds) {
  const issues = [];
  const seen = new Map();
  for (const item of plan.items || []) {
    if (!VALID_ACTIONS.has(item.action)) {
      issues.push({ kind: 'UNSUPPORTED_ACTION', gateId: item.gateId, action: item.action });
    }
    if (seen.has(item.gateId)) {
      issues.push({ kind: 'DUPLICATE_ENTRY', gateId: item.gateId });
    } else {
      seen.set(item.gateId, item);
    }
  }
  for (const id of expectedAllMandatoryIds) {
    if (!seen.has(id)) issues.push({ kind: 'ABSENT_MANDATORY', gateId: id });
  }
  for (const id of expectedMustExecuteIds) {
    const it = seen.get(id);
    if (it && it.action === 'PRESERVE_EXISTING_EVIDENCE') {
      issues.push({ kind: 'INCORRECT_PRESERVATION', gateId: id });
    }
  }
  return { ok: issues.length === 0, issues };
}

const graph = buildDependencyGraph({
  nodes: [
    { id: 'gate:g-sync', kind: 'verification_gate' },
    { id: 'gate:g-ui', kind: 'verification_gate' },
    { id: 'file:src/sync.mjs', kind: 'source_file' },
    { id: 'file:src/ui.mjs', kind: 'source_file' },
    { id: 'file:docs/NOTES.md', kind: 'documentation' },
  ],
  edges: [
    { from: 'gate:g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' },
    { from: 'gate:g-ui', to: 'file:src/ui.mjs', type: 'covers', certainty: 'CERTAIN' },
  ],
});

const checks = [];

// MD53-01 (C53-IR-001): Individual omission and mismatch controls for ALL SIX freshness identities
{
  const plan = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    receiptIds: { 'gate:g-sync': 'rcpt-001' },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
  });
  const validCurrent = {
    graphDigest: plan.graphDigest,
    contractHash: plan.contractHash,
    engineeringStateDigest: plan.engineeringStateDigest,
    evidenceStateDigest: plan.evidenceStateDigest,
    obligationDigest: plan.obligationDigest,
    changeSetDigest: plan.changeSetDigest,
  };
  assert.equal(isPlanCurrent(plan, validCurrent), true);

  const keys = Object.keys(validCurrent);
  for (const k of keys) {
    const omitted = { ...validCurrent };
    delete omitted[k];
    assert.equal(isPlanCurrent(plan, omitted), false, `omitting ${k} must return false`);
    assert.equal(isPlanCurrent(plan, { ...validCurrent, [k]: null }), false, `null ${k} must return false`);
    assert.equal(isPlanCurrent(plan, { ...validCurrent, [k]: '' }), false, `empty ${k} must return false`);
    assert.equal(isPlanCurrent(plan, { ...validCurrent, [k]: 'mismatch' }), false, `mismatch ${k} must return false`);
  }
  checks.push({ id: 'MD53-01_six_identity_omission_and_mismatch_controls', pass: true, checkedIdentities: keys });
}

// MD53-02 (C53-IR-002): Caller-declared PASS cannot authorize PRESERVE_EXISTING_EVIDENCE
{
  const callerPlan = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceAuthority: 'CALLER_DECLARED',
  });
  assert.equal(callerPlan.items[0].action, 'CONSERVATIVE_FALLBACK');
  assert.equal(callerPlan.items[0].reason, 'caller_declared_evidence_cannot_authorize_preservation');
  assert.equal(evaluatePlanAgainstOracle(callerPlan, ['gate:g-sync'], ['gate:g-sync']).ok, true);
  checks.push({ id: 'MD53-02_caller_declared_pass_cannot_preserve', pass: true, action: callerPlan.items[0].action });
}

// MD53-03 (C53-IR-003): Receipt replacement with identical PASS status invalidates plan currency
{
  const p1 = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    receiptIds: { 'gate:g-sync': 'rcpt-A' },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
  });
  const p2 = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    receiptIds: { 'gate:g-sync': 'rcpt-B' },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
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
  checks.push({ id: 'MD53-03_receipt_replacement_invalidates_currency', pass: true });
}

// MD53-04 (C53-IR-004 & C53-IR-005): Controlled comparative execution (whole-project vs S5.1 scoped vs adaptive)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s53-md-cmp-'));
  try {
    write(dir, 'package.json', '{"name":"s53-md-cmp","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
    write(dir, 'src/ui.mjs', 'export const ui = () => "ok";\n');
    write(dir, 'docs/NOTES.md', '# Init\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    const cmdSync = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 1) process.exit(2); })"';
    const cmdUi = 'node -e "import(\'./src/ui.mjs\').then(m => { if (m.ui() !== \'ok\') process.exit(2); })"';
    const contract = registerTaskContract({
      taskId: 'md-cmp-task',
      projectDir: dir,
      scope: 'Comparative execution fixture',
      mandatoryRequirements: ['REQ-SYNC', 'REQ-UI'],
      gates: [
        { gateId: 'g-sync', title: 'Sync', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmdSync, verificationScope: { inputs: ['src/sync.mjs'] } },
        { gateId: 'g-ui', title: 'UI', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmdUi, verificationScope: { inputs: ['src/ui.mjs'] } },
      ],
    });
    run(cmdSync, dir);
    run(cmdUi, dir);
    const rSync = recordExecutionReceipt(dir, { taskId: 'md-cmp-task', gateId: 'g-sync', command: cmdSync, status: 'PASS', exitCode: 0, ...getGitState(dir), artifactHashes: {} });
    const rUi = recordExecutionReceipt(dir, { taskId: 'md-cmp-task', gateId: 'g-ui', command: cmdUi, status: 'PASS', exitCode: 0, ...getGitState(dir), artifactHashes: {} });

    // Edit ONLY src/sync.mjs (ui.mjs unchanged)
    write(dir, 'src/sync.mjs', 'export const sync = () => 99;\n');
    let syncFailed = false;
    try { run(cmdSync, dir); } catch { syncFailed = true; }
    assert.equal(syncFailed, true);
    run(cmdUi, dir); // UI still passes

    const s51 = computeTaskState(dir, 'md-cmp-task');
    assert.equal(s51.gateStates['g-sync'].status, 'STALE');
    assert.equal(s51.gateStates['g-ui'].status, 'PASS');

    const adaptivePlan = buildVerificationPlan({
      obligations: [
        { gateId: 'gate:g-sync', mandatory: true },
        { gateId: 'gate:g-ui', mandatory: true },
      ],
      evidenceStates: {
        'gate:g-sync': s51.gateStates['g-sync'].status,
        'gate:g-ui': s51.gateStates['g-ui'].status,
      },
      receiptIds: {
        'gate:g-sync': rSync.receiptId,
        'gate:g-ui': rUi.receiptId,
      },
      graph,
      changedNodes: ['file:src/sync.mjs'],
      contractHash: contract.contractHash,
      engineeringStateDigest: getGitState(dir).workingTreeDigest || 'clean',
      evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
    });

    const oracle = evaluatePlanAgainstOracle(adaptivePlan, ['gate:g-sync'], ['gate:g-sync', 'gate:g-ui']);
    assert.equal(oracle.ok, true);

    checks.push({
      id: 'MD53-04_controlled_comparative_execution',
      pass: true,
      wholeProjectSelected: 2,
      s51ScopedInvalidated: ['g-sync'],
      s51ScopedPreserved: ['g-ui'],
      adaptiveSelected: adaptivePlan.summary.executeCount,
      adaptivePreserved: adaptivePlan.summary.preserveCount,
      syncFunctionalFailedAfterMutation: syncFailed,
      uiFunctionalStillPassed: true,
      oracleOk: oracle.ok,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// MD53-05 (C53-IR-005): Preserve all 4 oracle negative controls
{
  const absent = evaluatePlanAgainstOracle({ items: [] }, ['g1'], ['g1']);
  const wrongPreserve = evaluatePlanAgainstOracle({ items: [{ gateId: 'g1', action: 'PRESERVE_EXISTING_EVIDENCE' }] }, ['g1'], ['g1']);
  const badAction = evaluatePlanAgainstOracle({ items: [{ gateId: 'g1', action: 'SKIP_FOREVER' }] }, ['g1'], ['g1']);
  const dup = evaluatePlanAgainstOracle({ items: [{ gateId: 'g1', action: 'TARGETED_REQUALIFICATION' }, { gateId: 'g1', action: 'PRESERVE_EXISTING_EVIDENCE' }] }, ['g1'], ['g1']);
  assert.equal(absent.issues[0].kind, 'ABSENT_MANDATORY');
  assert.equal(wrongPreserve.issues[0].kind, 'INCORRECT_PRESERVATION');
  assert.equal(badAction.issues[0].kind, 'UNSUPPORTED_ACTION');
  assert.equal(dup.issues[0].kind, 'DUPLICATE_ENTRY');
  checks.push({ id: 'MD53-05_four_oracle_negative_controls', pass: true });
}

const modPath = path.resolve('mcp-server/dist/verification-planner.js');
const report = {
  suite: 'VG-S53-MD-RESIDUAL-QUALIFICATION',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  plannerModulePath: 'mcp-server/dist/verification-planner.js',
  plannerModuleSha256: sha256File(modPath),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.3-milestone-d/MD53_RESIDUAL_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
