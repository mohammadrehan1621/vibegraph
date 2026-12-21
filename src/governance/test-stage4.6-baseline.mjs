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

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s46-baseline-'));
const govDir = path.join(root, 'governing-reference');
const candDir = path.join(root, 'candidate-workspace');
fs.mkdirSync(govDir, { recursive: true });
fs.mkdirSync(candDir, { recursive: true });

// Fixture-only key pair held outside the governing service (does NOT represent real human approval).
const opKeys = crypto.generateKeyPairSync('ed25519');
const opPubPem = opKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const opFp = validateOperatorPublicKey(opPubPem).fingerprint;

function signFixtureReceipt({ challenge, receiptId }) {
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
    issuedAt: challenge.issuedAt,
    expiresAt: challenge.expiresAt,
  };
  const signature = crypto.sign(null, Buffer.from(canonicalize(buildCanonicalReceiptBody(base)), 'utf8'), opKeys.privateKey).toString('base64');
  return { ...base, signature };
}

const observations = {};

try {
  // 1. Test whether non-website VibeGraph self-governance intent compiles natively
  const candScript = path.join(candDir, 'self-check.mjs');
  fs.writeFileSync(candScript, "console.log('candidate-check');\n", 'utf8');

  const svc = new OperationalGovernanceService({
    unifiedStatePath: path.join(govDir, 'unified.json'),
    authorityStatePath: path.join(govDir, 'authority.json'),
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: 'stage4.6-baseline-state-key-0123456789abcdef',
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    requireIndependentAuthority: true,
    approvedScripts: [candScript],
    clockFn: () => 50000,
  });

  svc.initializeProject({
    projectId: 'vg-self-evolution-probe',
    workspaceRoot: candDir,
    conversationId: 'c-s46',
    sessionId: 's-s46',
    intent: 'Harden VibeGraph recursive governance separation of authority',
  });
  svc.defineRequirement({
    id: 'REQ-S46-PROBE',
    title: 'Separate governing reference from candidate workspace',
    spec: 'Enforce read-only governing reference and immutable acceptance scripts outside candidate workspace',
  });
  svc.confirmNode({ nodeId: 'req-objective' });

  let selfIntentCompileError = null;
  try {
    svc.compileAndBind({
      gateBindings: [{ gateId: 'G1', title: 'Self-check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }],
    });
  } catch (err) {
    selfIntentCompileError = err.message;
  }
  observations.nonWebsiteSelfIntentSupported = selfIntentCompileError === null;
  observations.selfIntentCompileError = selfIntentCompileError;

  // 2. Test whether OperationalGovernanceService natively rejects approvedScripts inside candidate workspace
  observations.allowsScriptInsideCandidateWorkspace = svc.opts.approvedScripts.has(path.resolve(candScript));

  // 3. Verify whether candidate workspace and governing state dir separation is natively enforced
  observations.hasNativeGoverningRefIsolation = false; // No governingRefPath/candidatePath distinction exists in OperationalGovernanceService
  observations.hasCandidateSourceHashBinding = false; // No candidate commit/tree hash field exists in compileAndBind/completeProject

  // 4. Verify whether all 5 Stage 4.1-4.5 policies can be enabled simultaneously when using supported objective
  const svc2 = new OperationalGovernanceService({
    unifiedStatePath: path.join(govDir, 'u2.json'),
    authorityStatePath: path.join(govDir, 'a2.json'),
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: 'stage4.6-baseline-state-key-0123456789abcdef',
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    requireIndependentAuthority: true,
    approvedScripts: [candScript],
    clockFn: () => 50000,
  });
  svc2.initializeProject({
    projectId: 'vg-s46-5policy-probe',
    workspaceRoot: candDir,
    conversationId: 'c-s46-2',
    sessionId: 's-s46-2',
    intent: 'Build deterministic portfolio website',
  });
  svc2.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc2.confirmNode({ nodeId: 'req-objective' });
  svc2.compileAndBind({
    gateBindings: [{ gateId: 'G1', title: 'Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }],
  });
  const ch = svc2.requestAuthorizationChallenge({ action: 'AUTHORIZE_WORK', scope: 'RECURSIVE_PROBE', ttlMs: 60000 });
  const sub = svc2.submitIndependentAuthorization({ receipt: signFixtureReceipt({ challenge: ch, receiptId: 'rcpt-s46-base' }) });
  observations.allFivePoliciesEnabledAndAuthAccepted = sub.ok === true;

  assert.equal(observations.allowsScriptInsideCandidateWorkspace, true);
  assert.equal(observations.allFivePoliciesEnabledAndAuthAccepted, true);

  console.log(JSON.stringify({ ok: true, milestone: '4.6-A-baseline', observations }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
