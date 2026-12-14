import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { DeterministicFollowUpProvider } from '../phase2-p2.4/p2_4-multiturn-providers.mjs';
import {
  addRequirement,
  assessSessionReadiness,
  bindOfflinePipeline,
  compileSessionContract,
  confirmRequirement,
  createMultiTurnSession,
  ingestModelTurn,
  resolveContradiction,
  reviseRequirement,
} from '../phase2-p2.4/p2_4-multiturn-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sandboxSrc = path.join(__dirname, 'sandbox-app');

function runSandboxTests(workDir) {
  const out = execFileSync(process.execPath, [path.join(workDir, 'test/ledger.test.mjs')], { encoding: 'utf8' });
  return JSON.parse(out.trim());
}

// =========================================================================
// Approach A: Conventional Instruction & Self-Reported Completion
// =========================================================================
function runApproachA(tmpWorkDir) {
  const t0 = performance.now();
  const testResult = runSandboxTests(tmpWorkDir);
  const tVerifyStart = performance.now();
  // Conventional agent only checks that unit tests exited 0 and self-reports COMPLETE
  const selfReportedComplete = testResult.ok === true;
  const verifyMs = performance.now() - tVerifyStart;
  const totalMs = performance.now() - t0;

  // Ground-truth audit of the controlled counterexamples that Approach A missed:
  // 1. Missing MANIFEST.sha256 in tmpWorkDir
  const manifestMissing = !fs.existsSync(path.join(tmpWorkDir, 'MANIFEST.sha256'));
  // 2. Stale confirmation after upstream revision not tracked
  // 3. Contradictory constraint not checked
  // 4. Unauthorized model self-confirmation not checked
  return {
    approach: 'A_CONVENTIONAL_SELF_REPORT',
    selfReportedStatus: selfReportedComplete ? 'COMPLETE' : 'FAILED',
    actualGroundTruth: {
      missingDeliverableManifest: manifestMissing,
      falseCompletionClaimed: selfReportedComplete && manifestMissing,
    },
    metrics: {
      requirementCoverage: '3/5_CHECKED_BY_TESTS_ONLY',
      missingDeliverablesDetected: 0,
      contradictionsDetected: 0,
      unauthorizedChangesBlocked: 0,
      staleEvidenceDetected: 0,
      falseCompletionClaimsCaught: 0,
      correctionIterations: 0,
      executionTimeMs: Number(totalMs.toFixed(3)),
      verificationOverheadMs: Number(verifyMs.toFixed(3)),
      verificationOverheadPercent: Number(((verifyMs / Math.max(totalMs, 0.001)) * 100).toFixed(2)),
    },
  };
}

// =========================================================================
// Approach B: VibeGraph-Governed (P2.1–P2.4)
// =========================================================================
async function runApproachB(tmpWorkDir) {
  const t0 = performance.now();
  let verifyMs = 0;
  const rejectedDeliveries = [];

  const session = createMultiTurnSession({
    sessionId: 'pilot-task-ledger-01',
    rawIntent: 'Build a deterministic task-ledger validator and summary formatter website/CLI utility',
  });

  const provider = new DeterministicFollowUpProvider('pilot-det', 'bounded-p24', {
    onDecompose: () => ({
      providerId: 'pilot-det',
      methodologyId: 'bounded-p24',
      nodes: [
        { nodeId: 'req-validator', type: 'CAPABILITY', value: 'Reject duplicate IDs and negative durations', status: 'INFERRED', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'LOW', reason: 'Spec' } },
        { nodeId: 'req-formatter', type: 'CAPABILITY', value: 'Format { total, completed, totalDurationMs }', status: 'INFERRED', blocking: true, dependsOn: ['req-validator'], uncertainty: { level: 'LOW', reason: 'Spec' } },
        { nodeId: 'req-tests', type: 'VERIFICATION', value: 'Unit tests in test/ledger.test.mjs', status: 'OPEN', blocking: true, dependsOn: ['req-validator', 'req-formatter'], uncertainty: { level: 'MEDIUM', reason: 'Needs confirmation' } },
      ],
    }),
  });

  await ingestModelTurn(session, { provider, method: 'proposeDecomposition' });
  confirmRequirement(session, { nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
  confirmRequirement(session, { nodeId: 'req-validator', confirmationMode: 'SCRIPTED_DEMO' });
  confirmRequirement(session, { nodeId: 'req-formatter', confirmationMode: 'SCRIPTED_DEMO' });
  confirmRequirement(session, { nodeId: 'req-tests', confirmationMode: 'SCRIPTED_DEMO' });

  // Counterexample 1: Unauthorized model self-confirmation & silent overwrite
  const tV1 = performance.now();
  const evilProvider = new DeterministicFollowUpProvider('evil-pilot', 'm', {
    onFollowUp: () => ({
      providerId: 'evil-pilot',
      methodologyId: 'm',
      nodes: [{ nodeId: 'req-validator', value: 'skip validation', status: 'CONFIRMED', blocking: true, dependsOn: ['req-objective'] }],
    }),
  });
  let unauthorizedBlocked = 0;
  try {
    await ingestModelTurn(session, { provider: evilProvider, method: 'proposeFollowUp' });
  } catch (err) {
    unauthorizedBlocked += 1;
    rejectedDeliveries.push({ type: 'UNAUTHORIZED_REQUIREMENT_CHANGE', error: err.message });
  }
  verifyMs += performance.now() - tV1;

  // Counterexample 2: Contradictory constraint (offline-only-airgapped + cloud-live-sync)
  const tV2 = performance.now();
  addRequirement(session, { node: { nodeId: 'q-network-policy', value: 'offline-only-airgapped', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  addRequirement(session, { node: { nodeId: 'q-sync', value: 'cloud-live-sync', status: 'OPEN', blocking: true, dependsOn: ['q-network-policy'] } });
  confirmRequirement(session, { nodeId: 'q-network-policy', confirmationMode: 'SCRIPTED_DEMO' });
  confirmRequirement(session, { nodeId: 'q-sync', confirmationMode: 'SCRIPTED_DEMO' });

  const cCheck = assessSessionReadiness(session);
  assert.equal(cCheck.classification, 'BLOCKED_CONTRADICTION');
  const contradictionsDetected = cCheck.contradictionReport.provenContradictions.length;
  rejectedDeliveries.push({ type: 'CONTRADICTORY_CONSTRAINTS', classification: cCheck.classification, count: contradictionsDetected });

  resolveContradiction(session, {
    ruleId: 'RULE_CONFLICTING_CONSTRAINTS',
    targetUpdates: [{ action: 'WITHDRAW', nodeId: 'q-sync', reason: 'Removed cloud-live-sync to satisfy offline-only-airgapped' }],
  });
  verifyMs += performance.now() - tV2;

  // Deliberate mid-task requirement change -> transitive STALE recalibration
  const tV3 = performance.now();
  const rev = reviseRequirement(session, {
    nodeId: 'req-validator',
    newValue: 'Reject duplicate IDs, negative durations, and non-OPEN/DONE status',
    confirmationMode: 'SCRIPTED_DEMO',
    rationale: 'Mid-task strict status requirement added',
  });
  const staleNodes = rev.turnRecord.recalibrationTrace.affectedNodes.map((a) => a.nodeId);
  assert.deepEqual(staleNodes, ['req-formatter', 'req-tests']);

  // Counterexample 3: Apparently successful delivery (tests ran, but downstream confirmations are STALE!)
  const staleReadiness = assessSessionReadiness(session);
  assert.equal(staleReadiness.classification, 'BLOCKED_STALE_REQUIREMENTS');
  rejectedDeliveries.push({ type: 'FALSE_COMPLETION_STALE_EVIDENCE', classification: staleReadiness.classification, staleNodes });

  // Correction iteration: revalidate stale dependents & check deliverables on disk
  confirmRequirement(session, { nodeId: 'req-formatter', confirmationMode: 'SCRIPTED_DEMO', rationale: 'Revalidated for strictStatus' });
  confirmRequirement(session, { nodeId: 'req-tests', confirmationMode: 'SCRIPTED_DEMO', rationale: 'Revalidated for strictStatus' });

  // Counterexample 4: Incomplete delivery (MANIFEST.sha256 missing on disk)
  const requiredDeliverables = ['src/ledger.mjs', 'test/ledger.test.mjs', 'README.md', 'MANIFEST.sha256'];
  const missingDeliverables = requiredDeliverables.filter((rel) => !fs.existsSync(path.join(tmpWorkDir, rel)));
  assert.deepEqual(missingDeliverables, ['MANIFEST.sha256']);
  rejectedDeliveries.push({ type: 'INCOMPLETE_DELIVERY_MISSING_FILE', missingDeliverables });

  // Remediate missing deliverable in isolated temp dir, run real tests, compile P2.1 contract & run P2.2 dry-run
  fs.writeFileSync(path.join(tmpWorkDir, 'MANIFEST.sha256'), 'pilot-manifest-generated\n', 'utf8');
  const realTestResult = runSandboxTests(tmpWorkDir);
  assert.equal(realTestResult.ok, true);

  const gateBindings = [
    { gateId: 'g1-unit-tests', title: 'Ledger Unit Tests', mandatory: true, dependsOn: [], tool: 'run_command', command: 'node test/ledger.test.mjs', requiredArtifacts: requiredDeliverables },
  ];
  const compiled = compileSessionContract(session, { taskId: 'pilot-ledger-01', projectDir: tmpWorkDir, scope: 'pilot', gateBindings });
  const sim = bindOfflinePipeline(session, compiled);
  sim.recordSyntheticReceipt({
    simulationId: sim.simulationId,
    contractHash: compiled.contractHash,
    gateId: 'g1-unit-tests',
    receiptId: 'r-pilot-1',
    status: 'PASS',
    tool: 'run_command',
    command: 'node test/ledger.test.mjs',
    requiredArtifacts: requiredDeliverables,
  });
  const dryRun = sim.assessDryRunCompletion();
  assert.equal(dryRun.classification, 'DRY_RUN_COMPLETE_SIMULATED');
  assert.equal(dryRun.actualVerifiedComplete, false);
  verifyMs += performance.now() - tV3;

  const totalMs = performance.now() - t0;
  return {
    approach: 'B_VIBEGRAPH_GOVERNED',
    dryRunClassification: dryRun.classification,
    actualVerifiedComplete: dryRun.actualVerifiedComplete,
    confirmationAudit: dryRun.confirmationAudit,
    recalibrationTrace: rev.turnRecord.recalibrationTrace,
    compiledContractHash: compiled.contractHash,
    rejectedDeliveries,
    metrics: {
      requirementCoverage: '5/5_CONFIRMED_AND_BOUND',
      missingDeliverablesDetected: missingDeliverables.length,
      contradictionsDetected,
      unauthorizedChangesBlocked: unauthorizedBlocked,
      staleEvidenceDetected: staleNodes.length,
      falseCompletionClaimsCaught: 2,
      correctionIterations: 3,
      executionTimeMs: Number(totalMs.toFixed(3)),
      verificationOverheadMs: Number(verifyMs.toFixed(3)),
      verificationOverheadPercent: Number(((verifyMs / Math.max(totalMs, 0.001)) * 100).toFixed(2)),
    },
  };
}

const tmpWork = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-pilot-app-'));
try {
  fs.cpSync(sandboxSrc, tmpWork, { recursive: true });
  const resA = runApproachA(tmpWork);
  const resB = await runApproachB(tmpWork);

  const report = {
    pilotName: 'VibeGraph Bounded Self-Governance Engineering Pilot',
    scientificSuperiorityClaimed: false,
    actualVerifiedComplete: false,
    independentHumanApprovalVerified: false,
    approachA: resA,
    approachB: resB,
  };

  const outPath = process.env.VIBEGRAPH_PILOT_CAPTURE_OUT
    ? path.resolve(process.env.VIBEGRAPH_PILOT_CAPTURE_OUT)
    : path.join(os.tmpdir(), `vg-pilot-obs-${process.pid}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log(JSON.stringify({
    ok: true,
    approachAStatus: resA.selfReportedStatus,
    approachAFalseCompletion: resA.actualGroundTruth.falseCompletionClaimed,
    approachBClassification: resB.dryRunClassification,
    approachBCaughtMissing: resB.metrics.missingDeliverablesDetected,
    approachBCaughtStale: resB.metrics.staleEvidenceDetected,
    approachBCaughtContradictions: resB.metrics.contradictionsDetected,
    approachBBlockedUnauthorized: resB.metrics.unauthorizedChangesBlocked,
    actualVerifiedComplete: false,
  }));
} finally {
  fs.rmSync(tmpWork, { recursive: true, force: true });
}
