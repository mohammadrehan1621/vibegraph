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

// Independent expected-obligation oracle (does NOT invoke buildVerificationPlan)
function computeMissedMandatory(plan, expectedMustExecuteIds) {
  const preserved = new Set(plan.items.filter((i) => i.action === 'PRESERVE_EXISTING_EVIDENCE').map((i) => i.gateId));
  return expectedMustExecuteIds.filter((id) => preserved.has(id));
}

function makeGraph() {
  return buildDependencyGraph({
    nodes: [
      { id: 'req:REQ-SYNC', kind: 'requirement' },
      { id: 'req:REQ-EXPORT', kind: 'requirement' },
      { id: 'req:REQ-UI', kind: 'requirement' },
      { id: 'gate:g-sync', kind: 'verification_gate' },
      { id: 'gate:g-export', kind: 'verification_gate' },
      { id: 'gate:g-ui', kind: 'verification_gate' },
      { id: 'file:src/sync.mjs', kind: 'source_file' },
      { id: 'file:src/export.mjs', kind: 'source_file' },
      { id: 'file:src/shared/hash.mjs', kind: 'source_file' },
      { id: 'file:src/ui/theme.mjs', kind: 'source_file' },
      { id: 'file:docs/NOTES.md', kind: 'documentation' },
      { id: 'cfg:package.json', kind: 'config' },
      { id: 'dyn:loader', kind: 'uncertain_boundary' },
    ],
    edges: [
      { from: 'req:REQ-SYNC', to: 'gate:g-sync', type: 'verified_by', certainty: 'CERTAIN' },
      { from: 'req:REQ-EXPORT', to: 'gate:g-export', type: 'verified_by', certainty: 'CERTAIN' },
      { from: 'req:REQ-UI', to: 'gate:g-ui', type: 'verified_by', certainty: 'CERTAIN' },
      { from: 'gate:g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' },
      { from: 'gate:g-export', to: 'file:src/export.mjs', type: 'covers', certainty: 'CERTAIN' },
      { from: 'gate:g-ui', to: 'file:src/ui/theme.mjs', type: 'covers', certainty: 'CERTAIN' },
      { from: 'file:src/sync.mjs', to: 'file:src/shared/hash.mjs', type: 'imports', certainty: 'CERTAIN' },
      { from: 'file:src/export.mjs', to: 'file:src/shared/hash.mjs', type: 'imports', certainty: 'CERTAIN' },
      { from: 'file:src/export.mjs', to: 'dyn:loader', type: 'dynamic_import', certainty: 'UNCERTAIN' },
      { from: 'gate:g-sync', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
      { from: 'gate:g-export', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
      { from: 'gate:g-ui', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
    ],
  });
}

const graph = makeGraph();
const baseObs = [
  { gateId: 'gate:g-sync', mandatory: true },
  { gateId: 'gate:g-export', mandatory: true },
  { gateId: 'gate:g-ui', mandatory: true },
];
const allPass = { 'gate:g-sync': 'PASS', 'gate:g-export': 'PASS', 'gate:g-ui': 'PASS' };

const scenarios = [];
function checkScenario(id, input, expectedMustExecute, extraAssert) {
  const plan = buildVerificationPlan({ ...input, graph });
  const missed = computeMissedMandatory(plan, expectedMustExecute);
  assert.equal(plan.advisoryOnly, true);
  assert.equal(missed.length, 0, `${id}: missed mandatory obligations: ${missed.join(', ')}`);
  if (extraAssert) extraAssert(plan);
  scenarios.push({
    id,
    pass: true,
    wholeProjectSelected: input.obligations.length,
    adaptiveSelected: plan.summary.executeCount,
    adaptivePreserved: plan.summary.preserveCount,
    conservativeCount: plan.summary.conservativeCount,
    missedMandatoryCount: missed.length,
    planDigest: plan.planDigest,
  });
}

// Original 12 Milestone A scenarios with independent oracle
checkScenario('A01_unchanged_valid', { obligations: baseObs, evidenceStates: allPass, changedNodes: [] }, []);
checkScenario('A02_localized_source', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['file:src/sync.mjs'] }, ['gate:g-sync']);
checkScenario('A03_shared_multilevel_dep', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['file:src/shared/hash.mjs'] }, ['gate:g-sync', 'gate:g-export']);
checkScenario('A04_unrelated_docs', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['file:docs/NOTES.md'] }, []);
checkScenario('A05_global_config', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['cfg:package.json'] }, ['gate:g-sync', 'gate:g-export', 'gate:g-ui']);
checkScenario('A06_missing_receipt', { obligations: baseObs, evidenceStates: { 'gate:g-export': 'PASS', 'gate:g-ui': 'PASS' }, changedNodes: [] }, ['gate:g-sync']);
checkScenario('A07_contract_changed', { obligations: baseObs, evidenceStates: allPass, changedNodes: [], contractChanged: true }, ['gate:g-sync', 'gate:g-export', 'gate:g-ui'], (p) => assert.equal(p.conservativeFallbackGlobal, true));
checkScenario('A08_uncertain_dependency', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['dyn:loader'] }, ['gate:g-export'], (p) => assert.equal(p.items.find((i) => i.gateId === 'gate:g-export').action, 'CONSERVATIVE_FALLBACK'));
checkScenario('A09_unknown_node', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['file:src/mystery.mjs'] }, ['gate:g-sync', 'gate:g-export', 'gate:g-ui'], (p) => assert.equal(p.conservativeFallbackGlobal, true));
checkScenario('A10_conflicting_evidence_and_graph', { obligations: baseObs, evidenceStates: { 'gate:g-sync': 'STALE', 'gate:g-export': 'PASS', 'gate:g-ui': 'PASS' }, changedNodes: ['file:docs/NOTES.md'] }, ['gate:g-sync']);
checkScenario('A11_new_mandatory_obligation', { obligations: [...baseObs, { gateId: 'gate:g-new', mandatory: true, isNew: true }], evidenceStates: allPass, changedNodes: [] }, ['gate:g-new'], (p) => assert.equal(p.items.find((i) => i.gateId === 'gate:g-new').action, 'ADDITIONAL_VERIFICATION'));
checkScenario('A12_multiple_simultaneous_changes', { obligations: baseObs, evidenceStates: allPass, changedNodes: ['file:src/sync.mjs', 'file:src/ui/theme.mjs'] }, ['gate:g-sync', 'gate:g-ui']);

// A53-IR-001: Negative control proving oracle detects an intentionally omitted mandatory gate
{
  const fakeBadPlan = { items: [{ gateId: 'gate:g-sync', action: 'PRESERVE_EXISTING_EVIDENCE' }] };
  const detectedMissed = computeMissedMandatory(fakeBadPlan, ['gate:g-sync']);
  assert.deepEqual(detectedMissed, ['gate:g-sync']);
  scenarios.push({ id: 'MB53-NEG_oracle_detects_missed_mandatory', pass: true, detectedMissed });
}

// A53-IR-003: Invalid/unknown/malformed evidence states force CONSERVATIVE_FALLBACK
checkScenario('MB53-01_invalid_and_unknown_evidence_states', {
  obligations: baseObs,
  evidenceStates: { 'gate:g-sync': 'BOGUS_STATE', 'gate:g-export': null, 'gate:g-ui': 'NOT_TESTED' },
  changedNodes: [],
}, ['gate:g-sync', 'gate:g-export', 'gate:g-ui'], (p) => {
  assert.equal(p.items.find((i) => i.gateId === 'gate:g-sync').action, 'CONSERVATIVE_FALLBACK');
  assert.equal(p.items.find((i) => i.gateId === 'gate:g-export').action, 'CONSERVATIVE_FALLBACK');
  assert.equal(p.items.find((i) => i.gateId === 'gate:g-ui').action, 'TARGETED_REQUALIFICATION');
});

// Duplicate/empty obligation identities rejected
assert.throws(() => buildVerificationPlan({ obligations: [{ gateId: 'g1', mandatory: true }, { gateId: 'g1', mandatory: true }], evidenceStates: {}, graph, changedNodes: [] }), /Duplicate obligation/);
assert.throws(() => buildVerificationPlan({ obligations: [{ gateId: '', mandatory: true }], evidenceStates: {}, graph, changedNodes: [] }), /non-empty string/);
scenarios.push({ id: 'MB53-02_reject_duplicate_and_empty_obligations', pass: true });

// A53-IR-004: Permutation invariance & stale-plan detection
{
  const p1 = buildVerificationPlan({ obligations: baseObs, evidenceStates: allPass, graph, changedNodes: ['file:src/sync.mjs', 'file:src/ui/theme.mjs'], contractHash: 'c1', engineeringStateDigest: 'e1' });
  const p2 = buildVerificationPlan({ obligations: [...baseObs].reverse(), evidenceStates: allPass, graph, changedNodes: ['file:src/ui/theme.mjs', 'file:src/sync.mjs'], contractHash: 'c1', engineeringStateDigest: 'e1' });
  assert.equal(p1.planDigest, p2.planDigest);
  assert.equal(isPlanCurrent(p1, { graphDigest: graph.graphDigest, contractHash: 'c1', engineeringStateDigest: 'e1' }), true);
  assert.equal(isPlanCurrent(p1, { graphDigest: graph.graphDigest, contractHash: 'c2', engineeringStateDigest: 'e1' }), false);
  scenarios.push({ id: 'MB53-03_permutation_invariance_and_stale_plan', pass: true, planDigest: p1.planDigest });
}

// A53-IR-002 & A53-IR-006: Live Stage 5.1 authoritative state feeding planner (incomplete graph cannot override STALE)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s53-live-'));
  try {
    write(dir, 'package.json', '{"name":"s53-live","type":"module"}\n');
    write(dir, 'src/sync.mjs', 'export const f = () => 1;\n');
    write(dir, 'docs/NOTES.md', '# Init\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);
    const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.f() !== 1) process.exit(2); })"';
    const contract = registerTaskContract({
      taskId: 's53-live-task',
      projectDir: dir,
      scope: 'Live S51 -> S53 planner check',
      mandatoryRequirements: ['REQ-S53'],
      gates: [{ gateId: 'gate:g-sync', title: 'Sync', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd }],
    });
    run(cmd, dir);
    recordExecutionReceipt(dir, { taskId: 's53-live-task', gateId: 'gate:g-sync', command: cmd, status: 'PASS', exitCode: 0, ...getGitState(dir), artifactHashes: {} });
    // Mutate source -> Stage 5.1 marks STALE
    write(dir, 'src/sync.mjs', 'export const f = () => 999;\n');
    const s51 = computeTaskState(dir, 's53-live-task');
    assert.equal(s51.gateStates['gate:g-sync'].status, 'STALE');
    // Feed STALE into planner with empty/incomplete changedNodes: STALE MUST override graph silence!
    const plan = buildVerificationPlan({
      obligations: [{ gateId: 'gate:g-sync', mandatory: true }],
      evidenceStates: { 'gate:g-sync': s51.gateStates['gate:g-sync'].status },
      graph,
      changedNodes: ['file:docs/NOTES.md'],
      contractHash: contract.contractHash,
    });
    assert.equal(plan.items[0].action, 'TARGETED_REQUALIFICATION');
    assert.equal(computeMissedMandatory(plan, ['gate:g-sync']).length, 0);
    scenarios.push({ id: 'MB53-04_live_s51_stale_overrides_graph_silence', pass: true, s51Status: 'STALE', action: plan.items[0].action });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const totalMissed = scenarios.reduce((acc, s) => acc + (s.missedMandatoryCount || 0), 0);
const modPath = path.resolve('mcp-server/dist/verification-planner.js');
const report = {
  suite: 'VG-S53-MB-ADAPTIVE-PLANNER',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  plannerModulePath: 'mcp-server/dist/verification-planner.js',
  plannerModuleSha256: sha256File(modPath),
  totalScenarios: scenarios.length,
  passedScenarios: scenarios.filter((s) => s.pass).length,
  computedMissedMandatoryTotal: totalMissed,
  scenarios,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.3-milestone-b/MB53_QUALIFICATION_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
