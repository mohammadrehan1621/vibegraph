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

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s47-baseline-'));
const govRoot = path.join(root, 'governing');
const candRoot = path.join(root, 'candidate');
fs.mkdirSync(govRoot, { recursive: true });
fs.mkdirSync(candRoot, { recursive: true });

const KEY = 'stage4.7-baseline-state-key-0123456789abcdef';
const govScript = path.join(govRoot, 'verify.mjs');
fs.writeFileSync(govScript, "console.log('s47-verify-ok');\n", 'utf8');
const candFile = path.join(candRoot, 'module.mjs');
fs.writeFileSync(candFile, 'export const v = 1;\n', 'utf8');
const frozenDigest = crypto.createHash('sha256').update('S47-BASELINE-CRITERIA').digest('hex');
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

// Fixture-only Ed25519 key pair (does NOT represent genuine human approval).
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

const observations = {};

try {
  const uPath = path.join(govRoot, 'unified.json');
  const aPath = path.join(govRoot, 'authority.json');
  const clock = 500000;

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

  // Collective lifecycle: all 6 policies enabled simultaneously
  svc.registerRecursiveTask({
    taskId: 'VG-S47-BASE-1',
    intent: 'Verify integrated 6-policy lifecycle properties in VibeGraph',
    requirements: ['REQ-S47-01'],
    governingRef: { commit: '4cfb0fbdbaa4b054ac2f9fbca432aa0451727014', tag: 'vibegraph-phase4.6-bounded-accepted-v1', root: govRoot },
    candidateRoot: candRoot,
    candidateCommit: 'cand-s47-01',
    relativeFiles: ['module.mjs'],
    frozenCriteriaDigest: frozenDigest,
    requiredRegressionSuites: ['s41', 's42', 's43', 's44', 's45', 's46'],
  });
  svc.initializeProject({
    projectId: 'vg-s47-base',
    workspaceRoot: candRoot,
    conversationId: 'c-s47',
    sessionId: 's-s47',
    intent: 'Build deterministic portfolio website',
  });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });
  svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
  svc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);

  const seq = [];
  seq.push(svc.completeProject().reason); // 1. Recursive verification missing

  svc.recordRecursiveVerification({
    source: 'GOVERNING_REFERENCE',
    governingCommit: '4cfb0fbdbaa4b054ac2f9fbca432aa0451727014',
    suiteResults: { s41: { exitCode: 0 }, s42: { exitCode: 0 }, s43: { exitCode: 0 }, s44: { exitCode: 0 }, s45: { exitCode: 0 }, s46: { exitCode: 0 } },
  });
  seq.push(svc.completeProject().reason); // 2. Independent auth missing

  const ch = svc.requestAuthorizationChallenge({ action: 'AUTHORIZE_WORK', scope: 'S47_BASE', ttlMs: 60000 });
  svc.submitIndependentAuthorization({ receipt: signFixtureReceipt({ challenge: ch, receiptId: 'rcpt-s47-base', nowMs: clock }) });
  seq.push(svc.completeProject().reason); // 3. Authenticated state missing

  svc.exportAuthenticatedRecord();
  seq.push(svc.completeProject().reason); // 4. Semantic correspondence missing

  const st = svc.getStatus();
  svc.recordSemanticCorrespondence({
    projectId: st.projectId,
    contractId: st.contractId,
    revision: st.revision,
    requirementId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    conditionId: 'UNIT',
    status: 'VALID',
    humanReviewed: true,
    review: { reviewer: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Fixture correspondence (not actual human sign-off)' },
  });
  svc.exportAuthenticatedRecord();
  seq.push(svc.completeProject().reason); // 5. Verification coverage missing

  svc.executeAndRecordLocalAcceptance({ scriptPath: govScript, conditionId: 'UNIT' });
  svc.exportAuthenticatedRecord();
  const comp = svc.completeProject();
  observations.gateSequence = seq;
  observations.allSixPoliciesCompleted = comp.completed === true;
  observations.actualPromoted = svc.getRecursiveGovernanceStatus().actualPromoted;
  observations.actualVerifiedComplete = svc.getStatus().actualVerifiedComplete;

  // Check collective invalidation after requirement revision
  svc.reviseRequirement({
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark',
  });
  observations.afterRevise = {
    completeReason: svc.completeProject().reason,
    authStateReason: svc.getAuthenticatedStateStatus().reason,
    indAuthReason: svc.getIndependentAuthorityStatus().reason,
    semanticOk: svc.getSemanticCorrespondenceStatus().ok,
    recursiveEligible: svc.getRecursiveGovernanceStatus().eligible,
  };

  assert.equal(observations.allSixPoliciesCompleted, true);
  assert.equal(observations.actualPromoted, false);
  assert.equal(observations.actualVerifiedComplete, false);
  assert.equal(observations.afterRevise.semanticOk, false);
  assert.equal(observations.afterRevise.recursiveEligible, false);

  console.log(JSON.stringify({ ok: true, milestone: '4.7-A-baseline', observations }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
