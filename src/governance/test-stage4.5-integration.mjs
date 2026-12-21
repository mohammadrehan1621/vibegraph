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

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s45-c-'));
const KEY = 'stage4.5-c-state-auth-key-0123456789abcdef';
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
const okScript = path.join(d, 'ok.mjs');
fs.writeFileSync(okScript, "console.log('ok');\n", 'utf8');

// Temporary fixture-only Ed25519 key pair (does NOT represent actual human authorization).
const opKeys = crypto.generateKeyPairSync('ed25519');
const opPubPem = opKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const opFp = validateOperatorPublicKey(opPubPem).fingerprint;

function signFixtureReceipt({ challenge, receiptId, nowMs, ttlMs = 60000, overrides = {} }) {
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
    ...overrides,
  };
  const sig = crypto.sign(null, Buffer.from(canonicalize(buildCanonicalReceiptBody(base)), 'utf8'), opKeys.privateKey).toString('base64');
  return { ...base, signature: sig };
}

try {
  let clock = 10000;
  const uPath = path.join(d, 'unified.json');
  const aPath = path.join(d, 'authority.json');

  const svc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'unused-legacy-secret',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    requireVerificationCoverage: true,
    requireIndependentAuthority: true,
    approvedScripts: [okScript],
    clockFn: () => clock,
  });

  svc.initializeProject({
    projectId: 's45-c',
    workspaceRoot: d,
    conversationId: 'c1',
    sessionId: 's1',
    intent: 'Build deterministic portfolio website',
  });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });
  svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
  svc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);

  // 1. Legacy authorizeWork rejected when requireIndependentAuthority is true
  assert.throws(() => svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'ANY', mode: 'SCRIPTED_DEMO' }), /INDEPENDENT_AUTHORITY_REQUIRED/);

  // 2. Completion blocked without independent authorization
  assert.equal(svc.completeProject().reason, 'INDEPENDENT_AUTHORIZATION_REQUIRED');

  // 3. Challenge issuance + rejected tampered receipt preserves pending challenge
  const ch1 = svc.requestAuthorizationChallenge({ action: 'AUTHORIZE_WORK', scope: 'STAGE_4_5_C', ttlMs: 60000 });
  const badReceipt = signFixtureReceipt({ challenge: ch1, receiptId: 'rcpt-bad', nowMs: clock, overrides: { scope: 'EXPANDED' } });
  assert.equal(svc.submitIndependentAuthorization({ receipt: badReceipt }).reason, 'SCOPE_MISMATCH');
  assert.equal(svc.pendingChallenges.has(ch1.challengeNonce), true);
  assert.equal(svc.consumedNonces.size, 0);

  // 4. Valid independently signed receipt accepted & enables completion once coverage + auth state pass
  const goodReceipt = signFixtureReceipt({ challenge: ch1, receiptId: 'rcpt-1', nowMs: clock });
  const sub1 = svc.submitIndependentAuthorization({ receipt: goodReceipt });
  assert.equal(sub1.ok, true);
  assert.equal(svc.getIndependentAuthorityStatus().ok, true);
  svc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'UNIT' });
  svc.exportAuthenticatedRecord();
  assert.equal(svc.completeProject().completed, true);

  // 5. Replayed receipt rejected
  assert.equal(svc.submitIndependentAuthorization({ receipt: goodReceipt }).reason, 'UNKNOWN_CHALLENGE');

  // 6. Commit trusted checkpoint & recover into a fresh service with weaker startup policies
  svc.commitTrustedCheckpoint({ allowFirstInitialization: true });
  const weakSvc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireAuthenticatedState: false,
    requireTrustedRecovery: false,
    requireVerificationCoverage: false,
    requireIndependentAuthority: false,
    clockFn: () => clock,
  });
  weakSvc.recoverFromTrustedCheckpoint();
  assert.equal(weakSvc.independentAuthorityPolicy.requireIndependentAuthority, true);
  assert.equal(weakSvc.consumedNonces.has(ch1.challengeNonce), true);
  assert.equal(weakSvc.usedReceiptIds.has('rcpt-1'), true);
  assert.equal(weakSvc.getIndependentAuthorityStatus().ok, true);

  // 7. Expiration via trusted service-side clock blocks completion
  clock += 70000;
  assert.equal(svc.getIndependentAuthorityStatus().reason, 'AUTHORIZATION_EXPIRED');
  assert.equal(svc.completeProject().reason, 'AUTHORIZATION_EXPIRED');

  // 8. Revocation blocks completion even within validity window
  clock = 10050;
  assert.equal(svc.getIndependentAuthorityStatus().ok, true);
  svc.revokeIndependentAuthorization({ receiptId: 'rcpt-1' });
  assert.equal(svc.getIndependentAuthorityStatus().reason, 'AUTHORIZATION_REVOKED');
  assert.equal(svc.completeProject().reason, 'AUTHORIZATION_REVOKED');

  // 9. Revision invalidates prior authorization
  svc.reviseRequirement({
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark',
  });
  assert.equal(svc.getIndependentAuthorityStatus().reason, 'INDEPENDENT_AUTHORIZATION_REQUIRED');

  // 10. Legacy compatibility explicitly preserved when requireIndependentAuthority is false
  const legacySvc = new OperationalGovernanceService({
    unifiedStatePath: path.join(d, 'u-legacy.json'),
    authorityStatePath: path.join(d, 'a-legacy.json'),
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    requireIndependentAuthority: false,
  });
  legacySvc.initializeProject({ projectId: 'legacy-demo', workspaceRoot: d, conversationId: 'c2', sessionId: 's2', intent: 'Build deterministic portfolio website' });
  legacySvc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  legacySvc.confirmNode({ nodeId: 'req-objective' });
  legacySvc.compileAndBind({ gateBindings: gates });
  assert.doesNotThrow(() => legacySvc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'DEMO', mode: 'SCRIPTED_DEMO' }));

  // 11. D-IR-001 & D-IR-002: All five mandatory policies enabled simultaneously + action/scope mismatch
  const fiveSvc = new OperationalGovernanceService({
    unifiedStatePath: path.join(d, 'u-five.json'),
    authorityStatePath: path.join(d, 'a-five.json'),
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    requireIndependentAuthority: true,
    approvedScripts: [okScript],
    clockFn: () => 20000,
  });
  fiveSvc.initializeProject({ projectId: 's45-five', workspaceRoot: d, conversationId: 'c5', sessionId: 's5', intent: 'Build deterministic portfolio website' });
  fiveSvc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  fiveSvc.confirmNode({ nodeId: 'req-objective' });
  fiveSvc.compileAndBind({ gateBindings: gates });
  fiveSvc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
  fiveSvc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);
  const chFive = fiveSvc.requestAuthorizationChallenge({ action: 'AUTHORIZE_WORK', scope: 'EXACT_SCOPE', ttlMs: 60000 });
  fiveSvc.submitIndependentAuthorization({ receipt: signFixtureReceipt({ challenge: chFive, receiptId: 'rcpt-five', nowMs: 20000 }) });
  // Wrong scope rejected even with valid signature
  assert.equal(fiveSvc.getIndependentAuthorityStatus({ action: 'AUTHORIZE_WORK', scope: 'WRONG_SCOPE' }).reason, 'SCOPE_MISMATCH');
  assert.equal(fiveSvc.getIndependentAuthorityStatus({ action: 'OTHER_ACTION', scope: 'EXACT_SCOPE' }).reason, 'ACTION_MISMATCH');
  // Valid independent auth does NOT bypass missing authenticated state
  assert.equal(fiveSvc.completeProject({ requiredAction: 'AUTHORIZE_WORK', requiredScope: 'EXACT_SCOPE' }).reason, 'AUTHENTICATED_STATE_REQUIRED');
  // Once auth state exported, semantic correspondence still blocks completion
  fiveSvc.exportAuthenticatedRecord();
  assert.equal(fiveSvc.completeProject({ requiredAction: 'AUTHORIZE_WORK', requiredScope: 'EXACT_SCOPE' }).reason, 'SEMANTIC_CORRESPONDENCE_UNQUALIFIED');
  // Record semantic correspondence; verification coverage still blocks completion
  const fiveSt = fiveSvc.getStatus();
  fiveSvc.recordSemanticCorrespondence({
    projectId: fiveSt.projectId,
    contractId: fiveSt.contractId,
    revision: fiveSt.revision,
    requirementId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    conditionId: 'UNIT',
    status: 'VALID',
    humanReviewed: true,
    review: { reviewer: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Fixture correspondence (not actual human sign-off)' },
  });
  fiveSvc.exportAuthenticatedRecord();
  assert.equal(fiveSvc.completeProject({ requiredAction: 'AUTHORIZE_WORK', requiredScope: 'EXACT_SCOPE' }).reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');
  // Satisfy acceptance execution & re-export authenticated state -> ALL 5 policies pass and project completes
  fiveSvc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'UNIT' });
  fiveSvc.exportAuthenticatedRecord();
  const fiveComplete = fiveSvc.completeProject({ requiredAction: 'AUTHORIZE_WORK', requiredScope: 'EXACT_SCOPE' });
  assert.equal(fiveComplete.completed, true);
  assert.equal(fiveComplete.reason, 'ALL_MANDATORY_CONDITIONS_VERIFIED');

  // 12. D-IR-003: Committed revocation record preserved across trusted recovery into a fresh service
  fiveSvc.revokeIndependentAuthorization({ receiptId: 'rcpt-five' });
  fiveSvc.commitTrustedCheckpoint({ allowFirstInitialization: true });
  const recFive = new OperationalGovernanceService({
    unifiedStatePath: path.join(d, 'u-five.json'),
    authorityStatePath: path.join(d, 'a-five.json'),
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: false,
    requireVerificationCoverage: false,
    requireAuthenticatedState: false,
    requireTrustedRecovery: false,
    requireIndependentAuthority: false,
    clockFn: () => 20000,
  });
  recFive.recoverFromTrustedCheckpoint();
  assert.equal(recFive.revokedReceiptIds.has('rcpt-five'), true);
  assert.equal(recFive.independentAuthorityPolicy.requireIndependentAuthority, true);
  assert.equal(recFive.semanticPolicy.requireSemanticCorrespondence, true);
  assert.equal(recFive.getIndependentAuthorityStatus({ action: 'AUTHORIZE_WORK', scope: 'EXACT_SCOPE' }).reason, 'AUTHORIZATION_REVOKED');

  console.log(JSON.stringify({ ok: true, milestone: '4.5-E', scenariosPassed: 12 }, null, 2));
} finally {
  fs.rmSync(d, { recursive: true, force: true });
}
