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

// B53-IR-001: Corrected independent mandatory obligation oracle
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

const checks = [];

// MC53-01 (B53-IR-001): Negative controls for every oracle failure mode
{
  const absent = evaluatePlanAgainstOracle({ items: [] }, ['g1'], ['g1']);
  const wrongPreserve = evaluatePlanAgainstOracle({ items: [{ gateId: 'g1', action: 'PRESERVE_EXISTING_EVIDENCE' }] }, ['g1'], ['g1']);
  const badAction = evaluatePlanAgainstOracle({ items: [{ gateId: 'g1', action: 'SKIP_FOREVER' }] }, ['g1'], ['g1']);
  const dup = evaluatePlanAgainstOracle({ items: [{ gateId: 'g1', action: 'TARGETED_REQUALIFICATION' }, { gateId: 'g1', action: 'PRESERVE_EXISTING_EVIDENCE' }] }, ['g1'], ['g1']);
  assert.equal(absent.issues[0].kind, 'ABSENT_MANDATORY');
  assert.equal(wrongPreserve.issues[0].kind, 'INCORRECT_PRESERVATION');
  assert.equal(badAction.issues[0].kind, 'UNSUPPORTED_ACTION');
  assert.equal(dup.issues[0].kind, 'DUPLICATE_ENTRY');
  checks.push({ id: 'MC53-01_oracle_negative_controls', pass: true, detectedKinds: ['ABSENT_MANDATORY', 'INCORRECT_PRESERVATION', 'UNSUPPORTED_ACTION', 'DUPLICATE_ENTRY'] });
}

const graph = buildDependencyGraph({
  nodes: [
    { id: 'gate:g-sync', kind: 'verification_gate' },
    { id: 'file:src/sync.mjs', kind: 'source_file' },
    { id: 'file:docs/NOTES.md', kind: 'documentation' },
  ],
  edges: [{ from: 'gate:g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' }],
});

// MC53-02 (B53-IR-002): Bound vs unbound plans & evidence-state drift without source change
{
  const unbound = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    graph,
    changedNodes: [],
  });
  assert.equal(unbound.bound, false);
  assert.equal(isPlanCurrent(unbound, { graphDigest: graph.graphDigest }), false);

  const bound = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceAuthority: 'CALLER_DECLARED',
  });
  assert.equal(bound.bound, true);
  assert.equal(bound.evidenceAuthority, 'CALLER_DECLARED');
  assert.equal(isPlanCurrent(bound, {
    graphDigest: graph.graphDigest,
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceStateDigest: bound.evidenceStateDigest,
    obligationDigest: bound.obligationDigest,
    changeSetDigest: bound.changeSetDigest,
  }), true);

  // Evidence changed without source change -> plan is stale
  const driftedEv = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'STALE' },
    graph,
    changedNodes: [],
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
  });
  assert.notEqual(bound.evidenceStateDigest, driftedEv.evidenceStateDigest);
  assert.equal(isPlanCurrent(bound, {
    graphDigest: graph.graphDigest,
    contractHash: 'ch-1',
    engineeringStateDigest: 'es-1',
    evidenceStateDigest: driftedEv.evidenceStateDigest,
  }), false);
  checks.push({ id: 'MC53-02_bound_vs_unbound_and_evidence_drift', pass: true });
}

// MC53-03 (B53-IR-004): Graph digest tampering caught even when changedNodes is EMPTY
{
  const tamperedGraph = { ...graph, graphDigest: 'f'.repeat(64) };
  const plan = buildVerificationPlan({
    obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
    evidenceStates: { 'gate:g-sync': 'PASS' },
    graph: tamperedGraph,
    changedNodes: [],
  });
  assert.equal(plan.conservativeFallbackGlobal, true);
  assert.ok(plan.fallbackReasons.includes('graph_digest_mismatch_or_malformed'));
  assert.equal(plan.items[0].action, 'CONSERVATIVE_FALLBACK');
  checks.push({ id: 'MC53-03_tampered_graph_caught_with_empty_changed_nodes', pass: true });
}

// MC53-04 (B53-IR-005, B53-IR-006, B53-IR-007): Genuine Stage 5.1 scoped evidence + functional negative + comparative
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s53-mc-scoped-'));
  try {
    write(dir, 'package.json', '{"name":"s53-mc-scoped","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export function sync() { return 42; }\n');
    write(dir, 'docs/NOTES.md', '# Init\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 42) process.exit(2); })"';
    const contract = registerTaskContract({
      taskId: 'mc53-scoped-task',
      projectDir: dir,
      scope: 'Genuine Stage 5.1 scoped evidence integration',
      mandatoryRequirements: ['REQ-SCOPED'],
      gates: [{
        gateId: 'g-sync',
        title: 'Sync Functional Check',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: cmd,
        verificationScope: { inputs: ['src/sync.mjs'] },
      }],
    });
    run(cmd, dir); // Functional check passes before mutation
    recordExecutionReceipt(dir, {
      taskId: 'mc53-scoped-task',
      gateId: 'g-sync',
      command: cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });

    // 1. Unrelated doc edit -> Stage 5.1 SCOPED_VERIFIED preserves PASS
    write(dir, 'docs/NOTES.md', '# Typo fix\n');
    const stUnrelated = computeTaskState(dir, 'mc53-scoped-task');
    assert.equal(stUnrelated.gateStates['g-sync'].status, 'PASS');
    assert.equal(stUnrelated.gateStates['g-sync'].scopeMode, 'SCOPED_VERIFIED');
    const pUnrelated = buildVerificationPlan({
      obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
      evidenceStates: { 'gate:g-sync': stUnrelated.gateStates['g-sync'].status },
      graph,
      changedNodes: ['file:docs/NOTES.md'],
      contractHash: contract.contractHash,
      engineeringStateDigest: getGitState(dir).workingTreeDigest || 'clean',
      evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
    });
    assert.equal(pUnrelated.items[0].action, 'PRESERVE_EXISTING_EVIDENCE');
    assert.equal(pUnrelated.evidenceAuthority, 'STAGE_5_1_AUTHORITATIVE');

    // 2. Relevant source mutation -> functional check FAILS, Stage 5.1 STALE overrides graph silence
    write(dir, 'src/sync.mjs', 'export function sync() { return 0; }\n');
    let functionalFailed = false;
    try { run(cmd, dir); } catch { functionalFailed = true; }
    assert.equal(functionalFailed, true, 'Functional command must detect mutation');

    const stMutated = computeTaskState(dir, 'mc53-scoped-task');
    assert.equal(stMutated.gateStates['g-sync'].status, 'STALE');
    const pMutated = buildVerificationPlan({
      obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
      evidenceStates: { 'gate:g-sync': stMutated.gateStates['g-sync'].status },
      graph,
      changedNodes: ['file:docs/NOTES.md'], // deliberately omit src/sync.mjs
      contractHash: contract.contractHash,
      engineeringStateDigest: getGitState(dir).workingTreeDigest || 'clean',
      evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
    });
    assert.equal(pMutated.items[0].action, 'TARGETED_REQUALIFICATION');
    assert.equal(evaluatePlanAgainstOracle(pMutated, ['gate:g-sync'], ['gate:g-sync']).ok, true);

    checks.push({
      id: 'MC53-04_live_s51_scoped_and_functional_negative',
      pass: true,
      unrelatedAction: pUnrelated.items[0].action,
      functionalFailedAfterMutation: functionalFailed,
      mutatedS51Status: stMutated.gateStates['g-sync'].status,
      mutatedPlanAction: pMutated.items[0].action,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const modPath = path.resolve('mcp-server/dist/verification-planner.js');
const report = {
  suite: 'VG-S53-MC-PLANNING-INTEGRITY',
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
fs.writeFileSync('docs/phase5/stage5.3-milestone-c/MC53_INTEGRITY_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
