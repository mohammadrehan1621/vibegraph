import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PINNED_ACCEPTANCE_HASHES,
  assessSessionReadiness,
  assessThreeLayerStatus,
  bindOfflinePipeline,
  compileSessionContract,
  confirmRequirement,
  confirmRequirementWithAcceptance,
  createMultiTurnSession,
  exportPilot3Session,
  restorePersistedSessionForContinuation,
  reviseRequirement,
  verifyAndRecordAcceptance,
} from './p3_evidence_governance.mjs';
import { addRequirement } from '../phase2-p2.4/p2_4-multiturn-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const s1AccPath = path.join(__dirname, 'frozen-acceptance/stage1-acceptance.test.mjs');
const s2AccPath = path.join(__dirname, 'frozen-acceptance/acceptance.test.mjs');
const s2RegPath = path.join(__dirname, 'frozen-acceptance/stage2-regression-v1.3.test.mjs');

function writeDisposableFixture(dir, { stage2 = false, broken = false } = {}) {
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'test'), { recursive: true });
  const impl = broken
    ? `export function evaluatePolicy() { return 'WRONG'; }\nexport function summarizeAudit() { return {}; }\n`
    : `export function evaluatePolicy(rules, context, options = {}) {
  if (!Array.isArray(rules)) throw new Error('rules must be an array');
  if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('context must be an object');
  let allow = false;
  let deny = false;
  for (const r of rules) {
    if (context[r.field] === r.equals) {
      if (r.effect === 'ALLOW') allow = true;
      if (r.effect === 'DENY') deny = true;
    }
  }
  if (${stage2 ? 'options.denyOverridesAllow === true && ' : ''}deny) return false;
  return allow;
}
export function summarizeAudit(events) {
  const ruleIds = [...new Set(events.map((e) => e.ruleId))].sort();
  return { total: events.length, allowed: events.filter((e) => e.allowed).length, denied: events.filter((e) => !e.allowed).length, ruleIds };
}\n`;
  fs.writeFileSync(path.join(dir, 'src/policyEval.mjs'), impl, 'utf8');
  fs.writeFileSync(path.join(dir, 'test/policyEval.test.mjs'), 'console.log("ok");\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'README.md'), '# Policy Eval\n', 'utf8');
  const sums = ['src/policyEval.mjs', 'test/policyEval.test.mjs', 'README.md'].map((rel) => {
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, rel))).digest('hex').toUpperCase();
    return `${h}  ${rel}`;
  }).join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'MANIFEST.sha256'), sums, 'utf8');
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p3-v11-'));
const fixGood = path.join(tmpRoot, 'good');
const fixBad = path.join(tmpRoot, 'bad');
writeDisposableFixture(fixGood, { stage2: false, broken: false });
writeDisposableFixture(fixBad, { stage2: false, broken: true });

try {
  const gateBindings = [{ gateId: 'g1', title: 'Accept', mandatory: true, dependsOn: [], tool: 'run_command', command: 'node acceptance.test.mjs' }];
  const s1 = createMultiTurnSession({ sessionId: 'p3-v11-sess', rawIntent: 'Build a deterministic policy-eval-cli website/utility' });
  addRequirement(s1, { node: { nodeId: 'req-eval', value: 'evaluatePolicy(rules, context)', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  addRequirement(s1, { node: { nodeId: 'req-accept', value: 'Stage 1 acceptance passes', status: 'OPEN', blocking: true, dependsOn: ['req-eval'] } });
  confirmRequirement(s1, { nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
  confirmRequirement(s1, { nodeId: 'req-eval', confirmationMode: 'SCRIPTED_DEMO' });

  // 1. Fabricated { passed: true, exitCode: 0 } rejected even when constraints are supplied
  assert.throws(
    () => confirmRequirementWithAcceptance(s1, { nodeId: 'req-accept', evidence: { passed: true, exitCode: 0 }, expectedStage: 'STAGE_1', expectedTargetDir: fixGood }),
    /FABRICATED_OR_UNVERIFIED_EVIDENCE_REJECTED/,
  );

  // 2. Direct unverified confirmRequirement does NOT grant verifiedSoftwareAcceptance
  confirmRequirement(s1, { nodeId: 'req-accept', confirmationMode: 'SCRIPTED_DEMO' });
  assert.equal(assessThreeLayerStatus(s1, null, null, { expectedStage: 'STAGE_1', expectedTargetDir: fixGood }).verifiedSoftwareAcceptance, false);

  // 2b. Empty directory rejected (null deliverable hashes)
  const emptyDir = path.join(tmpRoot, 'empty-dir');
  fs.mkdirSync(emptyDir, { recursive: true });
  assert.throws(
    () => verifyAndRecordAcceptance(s1, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: s1AccPath, targetDir: emptyDir }),
    /MISSING_DELIVERABLE_HASHES_REJECTED/,
  );

  // 2c. Pre-execution authorization: unapproved script creating marker file + returning {ok:true} is rejected BEFORE execution
  const markerPath = path.join(tmpRoot, 'marker-should-not-exist.txt');
  const fakeScript = path.join(tmpRoot, 'fake-ok.mjs');
  const fakeCode = `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(markerPath)}, 'executed'); console.log(JSON.stringify({ ok: true }));`;
  fs.writeFileSync(fakeScript, fakeCode, 'utf8');
  const fakeHash = crypto.createHash('sha256').update(fs.readFileSync(fakeScript)).digest('hex').toUpperCase();
  assert.throws(
    () => verifyAndRecordAcceptance(s1, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: fakeScript, targetDir: fixGood }),
    /UNAPPROVED_OR_MODIFIED_ACCEPTANCE_SUITE_REJECTED/,
  );
  assert.equal(fs.existsSync(markerPath), false, 'Unapproved script must NOT execute');

  // 2c-2. Registry is frozen & caller-supplied expectedScriptHash override cannot authorize arbitrary script
  assert.equal(Object.isFrozen(PINNED_ACCEPTANCE_HASHES), true);
  assert.throws(() => { PINNED_ACCEPTANCE_HASHES.STAGE_1 = fakeHash; }, TypeError);
  assert.throws(
    () => confirmRequirementWithAcceptance(s1, { nodeId: 'req-accept', evidence: { passed: true, exitCode: 0, acceptanceScriptHash: fakeHash }, expectedStage: 'STAGE_1', expectedTargetDir: fixGood, expectedScriptHash: fakeHash }),
    /FABRICATED_OR_UNVERIFIED_EVIDENCE_REJECTED/,
  );

  // 2d. Missing mandatory verification constraints rejected
  assert.throws(
    () => confirmRequirementWithAcceptance(s1, { nodeId: 'req-accept', evidence: { passed: true, exitCode: 0 } }),
    /MISSING_MANDATORY_VERIFICATION_CONSTRAINTS/,
  );

  // 3. Incorrect implementation rejected
  const badEv = verifyAndRecordAcceptance(s1, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: s1AccPath, targetDir: fixBad });
  assert.equal(badEv.passed, false);
  assert.throws(
    () => confirmRequirementWithAcceptance(s1, { nodeId: 'req-accept', evidence: badEv, expectedStage: 'STAGE_1', expectedTargetDir: fixBad }),
    /ACCEPTANCE_EXECUTION_FAILED/,
  );

  // 4. Correct Stage 1 implementation accepted & wrong targetDir rejected
  const goodS1Ev = verifyAndRecordAcceptance(s1, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: s1AccPath, targetDir: fixGood });
  assert.throws(
    () => confirmRequirementWithAcceptance(s1, { nodeId: 'req-accept', evidence: goodS1Ev, expectedStage: 'STAGE_1', expectedTargetDir: fixBad }),
    /WRONG_TARGET_DIR_REJECTED/,
  );
  confirmRequirementWithAcceptance(s1, { nodeId: 'req-accept', evidence: goodS1Ev, expectedStage: 'STAGE_1', expectedTargetDir: fixGood });
  const c1 = compileSessionContract(s1, { taskId: 'p3-s1', projectDir: '.', scope: 's1', gateBindings });

  // 5. Cross-session evidence rejected
  const sOther = createMultiTurnSession({ sessionId: 'p3-other-sess', rawIntent: 'Build a deterministic policy-eval-cli website/utility' });
  addRequirement(sOther, { node: { nodeId: 'req-accept', value: 'x', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  assert.throws(
    () => confirmRequirementWithAcceptance(sOther, { nodeId: 'req-accept', evidence: goodS1Ev, expectedStage: 'STAGE_1', expectedTargetDir: fixGood }),
    /CROSS_SESSION_EVIDENCE_REJECTED/,
  );

  // 6. Persisted-session restoration preserves identity & revision continuity
  const persisted = JSON.stringify(exportPilot3Session(s1));
  const restored = restorePersistedSessionForContinuation(persisted);
  assert.equal(restored.sameSessionId, true);
  assert.equal(restored.revisionHashesMatch, true);

  // 7. Stage 2 revision -> Stage 1 evidence rejected as stale/wrong stage
  reviseRequirement(restored.session, { nodeId: 'req-eval', newValue: 'denyOverridesAllow', confirmationMode: 'SCRIPTED_DEMO' });
  assert.equal(assessSessionReadiness(restored.session).classification, 'BLOCKED_STALE_REQUIREMENTS');
  assert.throws(
    () => confirmRequirementWithAcceptance(restored.session, { nodeId: 'req-accept', evidence: goodS1Ev, expectedStage: 'STAGE_2', expectedTargetDir: fixGood }),
    /STALE_REQUIREMENT_EVIDENCE_REJECTED|WRONG_STAGE_OR_SUITE_EVIDENCE_REJECTED/,
  );

  // 8. Wrong acceptance suite (Stage 1 script for Stage 2) rejected pre-execution
  writeDisposableFixture(fixGood, { stage2: true, broken: false });
  assert.throws(
    () => verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_2', acceptanceScriptPath: s1AccPath, targetDir: fixGood }),
    /UNAPPROVED_OR_MODIFIED_ACCEPTANCE_SUITE_REJECTED/,
  );

  // 9. Stage 2 composite gate counterexamples:
  writeDisposableFixture(fixGood, { stage2: true, broken: false });
  // 9a. Missing STAGE_1 (for Stage 2) & missing STAGE_2_REGRESSION rejected
  const goodS2Ev = verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_2', acceptanceScriptPath: s2AccPath, targetDir: fixGood });
  assert.throws(
    () => confirmRequirementWithAcceptance(restored.session, { nodeId: 'req-accept', evidence: goodS2Ev, expectedStage: 'STAGE_2', expectedTargetDir: fixGood }),
    /STALE_REQUIREMENT_EVIDENCE_REJECTED|MISSING_MANDATORY_STAGE_EVIDENCE/,
  );

  // 9b. Stage 1 FAIL + Stage 2 PASS -> rejected, and failure record preserved!
  const badS1ForS2 = verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: s1AccPath, targetDir: fixBad });
  assert.equal(badS1ForS2.passed, false);
  assert.throws(
    () => confirmRequirementWithAcceptance(restored.session, { nodeId: 'req-accept', evidence: goodS2Ev, expectedStage: 'STAGE_2', expectedTargetDir: fixGood }),
    /WRONG_TARGET_DIR_REJECTED|ACCEPTANCE_EXECUTION_FAILED/,
  );

  // 9c. Stage 1 PASS + Regression FAIL + Stage 2 PASS -> rejected!
  verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: s1AccPath, targetDir: fixGood });
  const badReg = verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_2_REGRESSION', acceptanceScriptPath: s2RegPath, targetDir: fixBad });
  assert.equal(badReg.passed, false);
  assert.throws(
    () => confirmRequirementWithAcceptance(restored.session, { nodeId: 'req-accept', evidence: goodS2Ev, expectedStage: 'STAGE_2', expectedTargetDir: fixGood }),
    /WRONG_TARGET_DIR_REJECTED|ACCEPTANCE_EXECUTION_FAILED/,
  );

  // 9d. Mismatched deliverableHashes across suites -> rejected!
  const fixOtherGood = path.join(tmpRoot, 'other-good');
  writeDisposableFixture(fixOtherGood, { stage2: true, broken: false });
  fs.appendFileSync(path.join(fixGood, 'README.md'), '\n# extra\n', 'utf8');
  verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_2_REGRESSION', acceptanceScriptPath: s2RegPath, targetDir: fixGood });
  assert.throws(
    () => confirmRequirementWithAcceptance(restored.session, { nodeId: 'req-accept', evidence: goodS2Ev, expectedStage: 'STAGE_2', expectedTargetDir: fixGood }),
    /MODIFIED_IMPLEMENTATION_EVIDENCE_REJECTED|MISMATCHED_IMPLEMENTATION_HASHES_ACROSS_SUITES/,
  );

  // 9e. Legitimate re-verification of all 3 suites on same implementation state -> succeeds while preserving earlier failure records!
  writeDisposableFixture(fixGood, { stage2: true, broken: false });
  verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: s1AccPath, targetDir: fixGood });
  const finalS2Ev = verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_2', acceptanceScriptPath: s2AccPath, targetDir: fixGood });
  verifyAndRecordAcceptance(restored.session, { nodeId: 'req-accept', stage: 'STAGE_2_REGRESSION', acceptanceScriptPath: s2RegPath, targetDir: fixGood });
  confirmRequirementWithAcceptance(restored.session, { nodeId: 'req-accept', evidence: finalS2Ev, expectedStage: 'STAGE_2', expectedTargetDir: fixGood });

  // Earlier failed Stage 1 & Regression records were preserved (append-only), never overwritten!
  assert.ok(restored.session.acceptanceEvidence['req-accept'].STAGE_1.some((r) => r.passed === false));
  assert.ok(restored.session.acceptanceEvidence['req-accept'].STAGE_2_REGRESSION.some((r) => r.passed === false));

  const c2 = compileSessionContract(restored.session, { taskId: 'p3-s2', projectDir: '.', scope: 's2', gateBindings });
  assert.notEqual(c1.contractHash, c2.contractHash);
  const sim = bindOfflinePipeline(restored.session, c2);
  sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: c2.contractHash, gateId: 'g1', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'node acceptance.test.mjs' });
  assert.equal(assessThreeLayerStatus(restored.session, c2, sim, { expectedStage: 'STAGE_2', expectedTargetDir: fixGood }).verifiedSoftwareAcceptance, true);

  // Modify implementation on disk -> verifiedSoftwareAcceptance immediately drops to false!
  fs.appendFileSync(path.join(fixGood, 'src/policyEval.mjs'), '\n// modified\n', 'utf8');
  const afterModify = assessThreeLayerStatus(restored.session, c2, sim, { expectedStage: 'STAGE_2', expectedTargetDir: fixGood });
  assert.equal(afterModify.verifiedSoftwareAcceptance, false);
  assert.match(afterModify.acceptanceRejectionReason, /MODIFIED_IMPLEMENTATION_EVIDENCE_REJECTED/);
  assert.equal(afterModify.actualVerifiedComplete, false);

  console.log(JSON.stringify({ ok: true, p3v14ChecksPassed: 20, compositeGateVerified: true, historicalFailuresPreserved: true, actualVerifiedComplete: false }));
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
