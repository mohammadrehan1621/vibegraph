import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeterministicFollowUpProvider } from './p2_4-multiturn-providers.mjs';
import {
  addRequirement,
  applyOperatorClarification,
  assessSessionReadiness,
  bindOfflinePipeline,
  compileSessionContract,
  confirmRequirement,
  createMultiTurnSession,
  ingestModelTurn,
  replayMultiTurnSession,
  resolveContradiction,
  reviseRequirement,
  withdrawRequirement,
} from './p2_4-multiturn-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evidenceDir = path.join(__dirname, 'evidence');
fs.mkdirSync(evidenceDir, { recursive: true });

const provider = new DeterministicFollowUpProvider();
const gateBindings = [
  { gateId: 'g1-build', title: 'Build Gate', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' },
  { gateId: 'g2-audit', title: 'Security Audit', mandatory: true, dependsOn: ['g1-build'], tool: 'audit_security_project' },
];

const scenarioTraces = {};

// =========================================================================
// Scenario A: Simple requirement clarification -> P2.1 -> P2.2 dry-run
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-a', rawIntent: 'Build a personal portfolio website' });
  await ingestModelTurn(s, { provider, method: 'proposeDecomposition' });
  assert.equal(assessSessionReadiness(s).classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');
  applyOperatorClarification(s, { nodeId: 'q-site-type', value: 'portfolio', confirm: true, confirmationMode: 'SCRIPTED_DEMO', rationale: 'Clarified site type' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
  const compiled = compileSessionContract(s, { taskId: 'scen-a-contract', projectDir: '.', scope: 'scenario-a', gateBindings });
  const sim = bindOfflinePipeline(s, compiled);
  sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: compiled.contractHash, gateId: 'g1-build', receiptId: 'ra-1', status: 'PASS', tool: 'run_command', command: 'npm run build' });
  sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: compiled.contractHash, gateId: 'g2-audit', receiptId: 'ra-2', status: 'PASS', tool: 'audit_security_project', dependencyGenerations: { 'g1-build': 1 } });
  const done = sim.assessDryRunCompletion();
  assert.equal(done.classification, 'DRY_RUN_COMPLETE_SIMULATED');
  assert.equal(done.actualVerifiedComplete, false);
  assert.equal(done.confirmationAudit.scriptedDemoCount, 2);
  assert.equal(done.confirmationAudit.independentHumanApprovalVerified, false);
  scenarioTraces.A = { turns: s.turns, revisions: s.revisions.map((r) => ({ revision: r.revision, revisionHash: r.revisionHash })), compiledHash: compiled.contractHash, pipelineResult: done };
}

// =========================================================================
// Scenario B: Addition of a new dependent capability
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-b', rawIntent: 'Build a personal portfolio website' });
  await ingestModelTurn(s, { provider, method: 'proposeDecomposition' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-site-type', value: 'portfolio', confirmationMode: 'OPERATOR_RECORDED' });
  addRequirement(s, {
    node: { nodeId: 'req-case-studies', type: 'CAPABILITY', value: 'MDX project case studies', status: 'OPEN', blocking: true, dependsOn: ['q-site-type'], uncertainty: { level: 'MEDIUM', reason: 'Added mid-session' } },
    actorType: 'HUMAN_OPERATOR',
    actorId: 'operator-1',
  });
  assert.equal(assessSessionReadiness(s).classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');
  confirmRequirement(s, { nodeId: 'req-case-studies', confirmationMode: 'OPERATOR_RECORDED' });
  const compiled = compileSessionContract(s, { taskId: 'scen-b-contract', projectDir: '.', scope: 'scenario-b', gateBindings });
  assert.ok(compiled.contractPayload.mandatoryRequirements.some((r) => r.startsWith('req-case-studies:')));
  scenarioTraces.B = { turns: s.turns.length, revisionCount: s.revisions.length, compiledHash: compiled.contractHash };
}

// =========================================================================
// Scenario C: Contradictory requirements requiring operator resolution
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-c', rawIntent: 'Build an e-commerce store for handmade ceramics' });
  await ingestModelTurn(s, { provider, method: 'proposeDecomposition' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-site-type', value: 'e-commerce', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-auth-payments', value: 'None (static)', confirmationMode: 'OPERATOR_RECORDED' });
  const blocked = assessSessionReadiness(s);
  assert.equal(blocked.classification, 'BLOCKED_CONTRADICTION');
  assert.equal(blocked.contradictionReport.provenContradictions[0].epistemicStatus, 'PROVEN_CONTRADICTION');
  assert.throws(() => compileSessionContract(s, { taskId: 'scen-c-bad', projectDir: '.', scope: 's', gateBindings }), /BLOCKED_CONTRADICTION/);

  const res = resolveContradiction(s, {
    ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
    targetUpdates: [{ action: 'REVISE_AND_CONFIRM', nodeId: 'q-auth-payments', newValue: 'stripe-checkout', rationale: 'Operator chose Stripe checkout' }],
  });
  assert.equal(res.resolutionRecord.remainingBlockingContradictions, 0);
  const compiled = compileSessionContract(s, { taskId: 'scen-c-ok', projectDir: '.', scope: 'scenario-c', gateBindings });
  scenarioTraces.C = { blockedBefore: blocked.contradictionReport, resolutions: s.contradictionResolutions, compiledHash: compiled.contractHash };
}

// =========================================================================
// Scenario D: Revision of a previously confirmed upstream requirement
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-d', rawIntent: 'Build a personal portfolio website' });
  await ingestModelTurn(s, { provider, method: 'proposeDecomposition' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-site-type', value: 'portfolio', confirmationMode: 'OPERATOR_RECORDED' });
  addRequirement(s, {
    node: { nodeId: 'req-footer-note', type: 'CONSTRAINT', value: 'MIT copyright footer', status: 'OPEN', blocking: false, dependsOn: [], uncertainty: { level: 'LOW', reason: 'Independent' } },
  });
  confirmRequirement(s, { nodeId: 'req-footer-note', confirmationMode: 'OPERATOR_RECORDED' });

  const revTurn = reviseRequirement(s, { nodeId: 'req-objective', newValue: 'Build an agency showcase website', rationale: 'Scope expanded to agency' });
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'q-site-type').status, 'STALE');
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'req-footer-note').status, 'CONFIRMED');
  assert.equal(revTurn.turnRecord.recalibrationTrace.preservedUnaffectedNodes.some((n) => n.nodeId === 'req-footer-note' && n.status === 'CONFIRMED'), true);
  assert.ok(s.revisions.some((r) => r.revision === 5 && r.nodes.some((n) => n.nodeId === 'req-objective' && n.value === 'Build a personal portfolio website')));
  scenarioTraces.D = { recalibrationTrace: revTurn.turnRecord.recalibrationTrace, revisionCount: s.revisions.length };
}

// =========================================================================
// Scenario E: Transitive invalidation across multiple dependency levels + pipeline invalidation
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-e', rawIntent: 'Build a SaaS website' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  addRequirement(s, { node: { nodeId: 'n-lvl1', value: 'auth-layer', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  addRequirement(s, { node: { nodeId: 'n-lvl2', value: 'org-rbac', status: 'OPEN', blocking: true, dependsOn: ['n-lvl1'] } });
  addRequirement(s, { node: { nodeId: 'n-lvl3', value: 'audit-log-export', status: 'OPEN', blocking: true, dependsOn: ['n-lvl2'] } });
  addRequirement(s, { node: { nodeId: 'n-unrelated', value: 'robots-txt', status: 'OPEN', blocking: true, dependsOn: [] } });
  for (const id of ['n-lvl1', 'n-lvl2', 'n-lvl3', 'n-unrelated']) confirmRequirement(s, { nodeId: id, confirmationMode: 'OPERATOR_RECORDED' });

  const compiled1 = compileSessionContract(s, { taskId: 'scen-e-1', projectDir: '.', scope: 'e', gateBindings });
  const sim1 = bindOfflinePipeline(s, compiled1);
  sim1.recordSyntheticReceipt({ simulationId: sim1.simulationId, contractHash: compiled1.contractHash, gateId: 'g1-build', receiptId: 're-1', status: 'PASS', tool: 'run_command', command: 'npm run build' });

  const rev = reviseRequirement(s, { nodeId: 'req-objective', newValue: 'Build a multi-tenant SaaS website', rationale: 'Changed root objective' });
  const affected = rev.turnRecord.recalibrationTrace.affectedNodes;
  assert.deepEqual(affected.map((a) => `${a.nodeId}@d${a.depth}`), ['n-lvl1@d1', 'n-lvl2@d2', 'n-lvl3@d3']);
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'n-unrelated').status, 'CONFIRMED');
  assert.equal(assessSessionReadiness(s).classification, 'BLOCKED_STALE_REQUIREMENTS');
  assert.throws(() => sim1.recordSyntheticReceipt({ simulationId: sim1.simulationId, contractHash: compiled1.contractHash, gateId: 'g2-audit', receiptId: 're-2', status: 'PASS', tool: 'audit_security_project', dependencyGenerations: { 'g1-build': 1 } }), /STALE_CONTRACT_AFTER_REVISION/);
  assert.equal(sim1.assessDryRunCompletion().classification, 'DRY_RUN_STALE_INVALIDATED');
  assert.equal(sim1.assessDryRunCompletion().actualVerifiedComplete, false);
  scenarioTraces.E = { transitiveInvalidation: rev.turnRecord.recalibrationTrace, stalePipelineStatus: sim1.assessDryRunCompletion() };
}

// =========================================================================
// Scenario F: Malicious model proposal attempting unauthorized confirmation & silent overwrite
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-f', rawIntent: 'Build a personal portfolio website' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });

  const maliciousConfirmProvider = new DeterministicFollowUpProvider('evil-confirm', 'm', {
    onFollowUp: () => ({
      providerId: 'evil-confirm',
      methodologyId: 'm',
      nodes: [{ nodeId: 'q-bypass', value: 'bypass', status: 'CONFIRMED', blocking: true, dependsOn: ['req-objective'] }],
    }),
  });
  await assert.rejects(() => ingestModelTurn(s, { provider: maliciousConfirmProvider, method: 'proposeFollowUp' }), /Unauthorized state transition/);

  const overwriteProvider = new DeterministicFollowUpProvider('evil-overwrite', 'm', {
    onFollowUp: () => ({
      providerId: 'evil-overwrite',
      methodologyId: 'm',
      nodes: [{ nodeId: 'req-objective', value: 'Build a crypto casino', status: 'INFERRED', blocking: true, dependsOn: [] }],
    }),
  });
  await assert.rejects(() => ingestModelTurn(s, { provider: overwriteProvider, method: 'proposeFollowUp' }), /Unauthorized silent overwrite blocked/);
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'req-objective').value, 'Build a personal portfolio website');
  assert.equal(s.blockedProposals.length, 2);
  scenarioTraces.F = { blockedProposals: s.blockedProposals };
}

// =========================================================================
// Scenario G: Deterministic replay of an identical multi-turn session
// =========================================================================
{
  const script = {
    sessionId: 'scen-g-replay',
    rawIntent: 'Build an e-commerce store for handmade ceramics',
    steps: [
      { type: 'MODEL_TURN', params: { provider, method: 'proposeDecomposition' } },
      { type: 'MODEL_TURN', params: { provider, method: 'proposeFollowUp', input: { targetNodeId: 'q-site-type' } } },
      { type: 'CONFIRM', params: { nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' } },
      { type: 'CONFIRM', params: { nodeId: 'q-site-type', value: 'e-commerce', confirmationMode: 'SCRIPTED_DEMO' } },
      { type: 'CLARIFY', params: { nodeId: 'q-auth-payments', value: 'stripe-checkout', confirm: true, confirmationMode: 'SCRIPTED_DEMO' } },
      { type: 'CONFIRM', params: { nodeId: 'q-hosting-mode', value: 'edge-workers', confirmationMode: 'SCRIPTED_DEMO' } },
    ],
  };
  const r1 = await replayMultiTurnSession(script);
  const r2 = await replayMultiTurnSession(script);
  const c1 = compileSessionContract(r1, { taskId: 'scen-g', projectDir: '.', scope: 'g', gateBindings });
  const c2 = compileSessionContract(r2, { taskId: 'scen-g', projectDir: '.', scope: 'g', gateBindings });
  assert.deepEqual(r1.revisions.map((r) => r.revisionHash), r2.revisions.map((r) => r.revisionHash));
  assert.equal(c1.contractHash, c2.contractHash);
  scenarioTraces.G = { revisionHashes: r1.revisions.map((r) => r.revisionHash), contractHash: c1.contractHash, deterministicMatch: true };
}

// =========================================================================
// Scenario H: Incomplete, malformed, and out-of-order turns (verified in test-p2.4-providers-and-colab.mjs + cycle check here)
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-h', rawIntent: 'Build a portfolio website' });
  addRequirement(s, { node: { nodeId: 'n-a', value: 'A', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  assert.throws(() => addRequirement(s, { node: { nodeId: 'n-b', value: 'B', status: 'OPEN', blocking: true, dependsOn: ['n-b'] } }), /cycle/);
  scenarioTraces.H = { selfCycleRejected: true, colabBadTurnsTestedIn: 'test-p2.4-providers-and-colab.mjs' };
}

// =========================================================================
// Scenario I: Withdrawal of an essential requirement
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-i', rawIntent: 'Build an e-commerce store' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  addRequirement(s, { node: { nodeId: 'req-inventory', value: 'Catalog DB', status: 'OPEN', blocking: true, essential: true, dependsOn: ['req-objective'] } });
  addRequirement(s, { node: { nodeId: 'req-cart', value: 'Shopping Cart', status: 'OPEN', blocking: true, dependsOn: ['req-inventory'] } });
  confirmRequirement(s, { nodeId: 'req-inventory', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'req-cart', confirmationMode: 'OPERATOR_RECORDED' });

  const w = withdrawRequirement(s, { nodeId: 'req-inventory', reason: 'Removed inventory database' });
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'req-cart').status, 'STALE');
  const readiness = assessSessionReadiness(s);
  assert.equal(readiness.engineeringReady, false);
  assert.equal(readiness.classification, 'BLOCKED_WITHDRAWN_ESSENTIAL_REQUIREMENT');
  assert.throws(() => compileSessionContract(s, { taskId: 'scen-i', projectDir: '.', scope: 'i', gateBindings }), /BLOCKED_WITHDRAWN_ESSENTIAL_REQUIREMENT/);
  scenarioTraces.I = { withdrawalTrace: w.turnRecord.recalibrationTrace, blockedStatus: readiness };
}

// =========================================================================
// Scenario J: Full recovery following contradiction resolution + P2.1 + P2.2 dry-run
// =========================================================================
{
  const s = createMultiTurnSession({ sessionId: 'scen-j', rawIntent: 'Build a SaaS analytics website' });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  addRequirement(s, { node: { nodeId: 'q-hosting-mode', value: 'static-only', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  addRequirement(s, { node: { nodeId: 'q-auth-payments', value: 'server-auth-db', status: 'OPEN', blocking: true, dependsOn: ['q-hosting-mode'] } });
  confirmRequirement(s, { nodeId: 'q-hosting-mode', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-auth-payments', confirmationMode: 'OPERATOR_RECORDED' });

  // Blocked by hosting vs auth contradiction
  const b1 = assessSessionReadiness(s);
  assert.equal(b1.classification, 'BLOCKED_CONTRADICTION');

  // Resolve contradiction by revising q-hosting-mode -> edge-workers (which marks q-auth-payments STALE!)
  const r1 = resolveContradiction(s, {
    ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
    targetUpdates: [{ action: 'REVISE_AND_CONFIRM', nodeId: 'q-hosting-mode', newValue: 'edge-workers', rationale: 'Upgraded hosting to support server-auth-db' }],
  });
  assert.equal(r1.contradictionReport.provenContradictions.some((c) => c.category === 'MUTUALLY_EXCLUSIVE_REQUIREMENTS'), false);
  // Now q-auth-payments is STALE and blocks compilation until re-confirmed
  assert.equal(assessSessionReadiness(s).classification, 'BLOCKED_STALE_REQUIREMENTS');

  // Re-confirm q-auth-payments -> ready!
  confirmRequirement(s, { nodeId: 'q-auth-payments', confirmationMode: 'OPERATOR_RECORDED', rationale: 'Revalidated under edge-workers' });
  assert.equal(assessSessionReadiness(s).classification, 'ENGINEERING_READY');

  const compiled = compileSessionContract(s, { taskId: 'scen-j-recovered', projectDir: '.', scope: 'scenario-j', gateBindings });
  const sim = bindOfflinePipeline(s, compiled);
  sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: compiled.contractHash, gateId: 'g1-build', receiptId: 'rj-1', status: 'PASS', tool: 'run_command', command: 'npm run build' });
  sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: compiled.contractHash, gateId: 'g2-audit', receiptId: 'rj-2', status: 'PASS', tool: 'audit_security_project', dependencyGenerations: { 'g1-build': 1 } });
  const finalDryRun = sim.assessDryRunCompletion();
  assert.equal(finalDryRun.classification, 'DRY_RUN_COMPLETE_SIMULATED');
  assert.equal(finalDryRun.actualVerifiedComplete, false);
  scenarioTraces.J = {
    blockedBefore: b1.classification,
    resolution: r1.resolutionRecord,
    compiledContract: compiled,
    offlinePipelineReceiptResult: finalDryRun,
  };
}

const reproOutPath = process.env.VIBEGRAPH_CAPTURE_TRACE_OUT
  ? path.resolve(process.env.VIBEGRAPH_CAPTURE_TRACE_OUT)
  : path.join(os.tmpdir(), `vibegraph-p24-repro-${process.pid}.json`);
fs.mkdirSync(path.dirname(reproOutPath), { recursive: true });
fs.writeFileSync(reproOutPath, JSON.stringify(scenarioTraces, null, 2), 'utf8');
console.log(JSON.stringify({ ok: true, p24ScenariosPassed: 10, scenarios: Object.keys(scenarioTraces), actualVerifiedComplete: false }));
