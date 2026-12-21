/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';
import { canonicalize } from './authenticated-state.mjs';
import {
  buildCanonicalReceiptBody,
  RECEIPT_ALGORITHM,
  RECEIPT_DOMAIN,
  RECEIPT_VERSION,
  validateOperatorPublicKey,
} from './independent-authority.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s46-c-'));
const govRoot = path.join(root, 'governing');
const candRoot = path.join(root, 'candidate');
fs.mkdirSync(govRoot, { recursive: true });
fs.mkdirSync(candRoot, { recursive: true });

const KEY = 'stage4.6-c-state-auth-key-0123456789abcdef';
const govScript = path.join(govRoot, 'verify.mjs');
fs.writeFileSync(govScript, "console.log('gov-verify-ok');\n", 'utf8');
const candFile = path.join(candRoot, 'feature.mjs');
fs.writeFileSync(candFile, 'export const version = 1;\n', 'utf8');
const candBadScript = path.join(candRoot, 'self-verify.mjs');
fs.writeFileSync(candBadScript, "console.log('self-claim');\n", 'utf8');

const frozenDigest = crypto.createHash('sha256').update('S46-01..S46-04-FROZEN').digest('hex');
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

// Fixture-only Ed25519 key pair (does NOT represent real human approval).
const opKeys = crypto.generateKeyPairSync('ed25519');
const opPubPem = opKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const opFp = validateOperatorPublicKey(opPubPem).fingerprint;

function signFixtureReceipt({ challenge, receiptId, nowMs, ttlMs = 60000 }) {
  const base = {
    version: RECEIPT_VERSION,
    domain: RECEIPT_DOMAIN,
    algorithm: RECEIPT_ALGORITHM,
    receiptId,
    operatorKeyFingerprint: opFp,
    challengeNonce: challenge.challengeNonce,
    projectId: challenge.projectId,
    revision: challenge.revision,
    contractId: challenge.contractId,
    action: challenge.action,
    scope: challenge.scope,
    contextDigest: challenge.contextDigest,
    issuedAt: nowMs,
    expiresAt: nowMs + ttlMs,
  };
  const signature = crypto.sign(null, Buffer.from(canonicalize(buildCanonicalReceiptBody(base)), 'utf8'), opKeys.privateKey).toString('base64');
  return { ...base, signature };
}

try {
  const uPath = path.join(govRoot, 'unified.json');
  const aPath = path.join(govRoot, 'authority.json');
  const clock = 100000;

  // 1. Candidate-resident approvedScript is rejected during registerRecursiveTask
  const badSvc = new OperationalGovernanceService({
    unifiedStatePath: path.join(govRoot, 'u-bad.json'),
    authorityStatePath: path.join(govRoot, 'a-bad.json'),
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireRecursiveGovernance: true,
    approvedScripts: [candBadScript],
    clockFn: () => clock,
  });
  assert.throws(() => badSvc.registerRecursiveTask({
    taskId: 'VG-BAD',
    intent: 'Modify VibeGraph governance boundary',
    requirements: ['REQ-S46-1'],
    governingRef: { commit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d', root: govRoot },
    candidateRoot: candRoot,
    candidateCommit: 'cand-001',
    relativeFiles: ['feature.mjs'],
    frozenCriteriaDigest: frozenDigest,
    requiredRegressionSuites: ['stage4.5'],
  }), /RECURSIVE_ISOLATION_REJECTED:CANDIDATE_WORKSPACE_CONTAINMENT_VIOLATION:APPROVED_SCRIPT/);

  // 2. Initialize authoritative service with ALL 5 Stage 4.1-4.5 policies + requireRecursiveGovernance
  const svc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    requireIndependentAuthority: true,
    requireRecursiveGovernance: true,
    approvedScripts: [govScript],
    clockFn: () => clock,
  });

  // 3. Register non-website SELF_EVOLUTION_ENGINEERING recursive task
  const taskSpec = svc.registerRecursiveTask({
    taskId: 'VG-S46-C-1',
    intent: 'Harden recursive governance isolation in VibeGraph',
    requirements: ['REQ-S46-01', 'REQ-S46-02'],
    governingRef: { commit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d', tag: 'vibegraph-phase4.5-bounded-accepted-v1', root: govRoot },
    candidateRoot: candRoot,
    candidateCommit: 'cand-commit-001',
    relativeFiles: ['feature.mjs'],
    frozenCriteriaDigest: frozenDigest,
    requiredRegressionSuites: ['stage4.1', 'stage4.2', 'stage4.3', 'stage4.4', 'stage4.5'],
  });
  assert.equal(taskSpec.intentType, 'SELF_EVOLUTION_ENGINEERING');
  assert.equal(svc.getRecursiveGovernanceStatus().eligible, false);
  assert.equal(svc.getRecursiveGovernanceStatus().reason, 'GOVERNING_VERIFICATION_MISSING');
  assert.equal(svc.getRecursiveGovernanceStatus().actualPromoted, false);

  // 4. Circular self-claim rejected
  svc.recordRecursiveVerification({
    source: 'CANDIDATE_SELF_CLAIM',
    governingCommit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d',
    suiteResults: { 'stage4.1': { exitCode: 0 }, 'stage4.2': { exitCode: 0 }, 'stage4.3': { exitCode: 0 }, 'stage4.4': { exitCode: 0 }, 'stage4.5': { exitCode: 0 } },
  });
  assert.equal(svc.getRecursiveGovernanceStatus().reason, 'CIRCULAR_SELF_VALIDATION_REJECTED');

  // 5. Governing verification recorded, still blocked on independent authorization
  svc.recordRecursiveVerification({
    source: 'GOVERNING_REFERENCE',
    governingCommit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d',
    suiteResults: { 'stage4.1': { exitCode: 0 }, 'stage4.2': { exitCode: 0 }, 'stage4.3': { exitCode: 0 }, 'stage4.4': { exitCode: 0 }, 'stage4.5': { exitCode: 0 } },
  });
  assert.equal(svc.getRecursiveGovernanceStatus().reason, 'INDEPENDENT_AUTHORIZATION_REQUIRED');

  // 6. Initialize governed project record (all 5 policies enforced)
  svc.initializeProject({
    projectId: 'vg-s46-c',
    workspaceRoot: candRoot,
    conversationId: 'c-s46-c',
    sessionId: 's-s46-c',
    intent: 'Build deterministic portfolio website',
  });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });
  svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
  svc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);

  const ch = svc.requestAuthorizationChallenge({ action: 'AUTHORIZE_WORK', scope: 'RECURSIVE_S46_C', ttlMs: 60000 });
  const sub = svc.submitIndependentAuthorization({ receipt: signFixtureReceipt({ challenge: ch, receiptId: 'rcpt-s46-c', nowMs: clock }) });
  assert.equal(sub.ok, true);

  // 7. Promotion eligibility now succeeds, yet actualPromoted remains false
  const eligibleSt = svc.getRecursiveGovernanceStatus();
  assert.equal(eligibleSt.eligible, true);
  assert.equal(eligibleSt.reason, 'RECURSIVE_PROMOTION_ELIGIBLE');
  assert.equal(eligibleSt.actualPromoted, false);

  // 8. Retrospective criteria mutation rejected
  assert.equal(svc.getRecursiveGovernanceStatus({ actualFrozenCriteriaDigest: '0'.repeat(64) }).reason, 'RETROSPECTIVE_CRITERIA_MUTATION');

  // 9. Stage 4.4 trusted recovery preserves recursive task, verification, and mandatory policies into weaker startup service
  svc.commitTrustedCheckpoint({ allowFirstInitialization: true });
  const recoveredSvc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: false,
    requireVerificationCoverage: false,
    requireAuthenticatedState: false,
    requireTrustedRecovery: false,
    requireIndependentAuthority: false,
    requireRecursiveGovernance: false,
    approvedScripts: [govScript],
    clockFn: () => clock,
  });
  recoveredSvc.recoverFromTrustedCheckpoint();
  assert.equal(recoveredSvc.recursiveGovernancePolicy.requireRecursiveGovernance, true);
  assert.equal(recoveredSvc.independentAuthorityPolicy.requireIndependentAuthority, true);
  assert.equal(recoveredSvc.getRecursiveGovernanceStatus().eligible, true);
  assert.equal(recoveredSvc.getRecursiveGovernanceStatus().actualPromoted, false);

  // 10. C46-IR-002: Simultaneous 6-policy completion succeeds when all conditions are satisfied
  const st6 = recoveredSvc.getStatus();
  recoveredSvc.recordSemanticCorrespondence({
    projectId: st6.projectId,
    contractId: st6.contractId,
    revision: st6.revision,
    requirementId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    conditionId: 'UNIT',
    status: 'VALID',
    humanReviewed: true,
    review: { reviewer: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Fixture correspondence (not actual human sign-off)' },
  });
  recoveredSvc.executeAndRecordLocalAcceptance({ scriptPath: govScript, conditionId: 'UNIT' });
  recoveredSvc.exportAuthenticatedRecord();
  const comp6 = recoveredSvc.completeProject();
  assert.equal(comp6.completed, true);
  assert.equal(comp6.reason, 'ALL_MANDATORY_CONDITIONS_VERIFIED');

  // 11. Candidate source drift detected after recovery
  fs.writeFileSync(candFile, 'export const version = 2;\n', 'utf8');
  assert.equal(recoveredSvc.getRecursiveGovernanceStatus().reason, 'CANDIDATE_SOURCE_DRIFT');

  console.log(JSON.stringify({ ok: true, milestone: '4.6-C-extended', scenariosPassed: 11 }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
