/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OperationalGovernanceService } from '../src/governance/operational-service.mjs';
import { canonicalize } from '../src/governance/authenticated-state.mjs';
import {
  buildCanonicalReceiptBody,
  RECEIPT_ALGORITHM,
  RECEIPT_DOMAIN,
  RECEIPT_VERSION,
  validateOperatorPublicKey,
} from '../src/governance/independent-authority.mjs';
import { computeCandidateManifestDigest } from '../src/governance/recursive-governance.mjs';

const GOVERNING_COMMIT = '4cfb0fbdbaa4b054ac2f9fbca432aa0451727014';
const GOVERNING_ACCEPTANCE_TAG = 'vibegraph-phase4.5-bounded-accepted-v1';
const SOURCE_FILE_REL = 'src/governance/semantic-correspondence.mjs';
const REAL_SOURCE_PATH = path.resolve(SOURCE_FILE_REL);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s46-ir004-'));
const govRoot = path.join(root, 'governing-ref');
const candRoot = path.join(root, 'candidate-ws');
const candFile = path.join(candRoot, SOURCE_FILE_REL);
fs.mkdirSync(govRoot, { recursive: true });
fs.mkdirSync(path.dirname(candFile), { recursive: true });

const sha256Text = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Fixture-only Ed25519 key pair held strictly outside the governing service.
// Explicitly does NOT represent genuine independent human authorization.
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
  // 1. Snapshot genuine VibeGraph source into isolated candidate workspace BEFORE modification
  const originalSource = fs.readFileSync(REAL_SOURCE_PATH, 'utf8');
  fs.writeFileSync(candFile, originalSource, 'utf8');
  const originalCandidateManifestDigest = computeCandidateManifestDigest(candRoot, [SOURCE_FILE_REL]);
  const originalSourceSha256 = sha256Text(originalSource);

  // 2. Establish prospective engineering requirements & frozen criteria BEFORE modifying candidate
  const prospectiveObjective = 'Add pure read-only helper summarizeCorrespondenceCounts(records, activeRevision) to src/governance/semantic-correspondence.mjs while preserving all existing exports identically.';
  const prospectiveCriteria = {
    taskId: 'VG-C46-IR-004-DEMO',
    governingCommit: GOVERNING_COMMIT,
    targetFile: SOURCE_FILE_REL,
    requirements: [
      'REQ-IR004-01: Preserve CORRESPONDENCE_STATUSES, createCorrespondenceRecord, and evaluateCorrespondenceSet behavior unchanged.',
      'REQ-IR004-02: Export summarizeCorrespondenceCounts(records, activeRevision) returning { total, validCount, staleCount, unresolvedCount }.',
    ],
  };
  const frozenCriteriaDigest = sha256Text(canonicalize(prospectiveCriteria));

  // 3. Author governing-reference verification script strictly inside govRoot (outside candidateRoot)
  const govVerifyScript = path.join(govRoot, 'verify-c46-ir-004.mjs');
  const candFileUrl = pathToFileURL(candFile).href;
  fs.writeFileSync(
    govVerifyScript,
    `import assert from 'node:assert/strict';
import {
  CORRESPONDENCE_STATUSES,
  createCorrespondenceRecord,
  evaluateCorrespondenceSet,
  summarizeCorrespondenceCounts,
} from ${JSON.stringify(candFileUrl)};

assert.ok(CORRESPONDENCE_STATUSES.has('VALID'));
const rec1 = createCorrespondenceRecord({ projectId: 'p', revision: 1, requirementId: 'R1', discoveryNodeId: 'n1', contractId: 'c1', conditionId: 'cond1', status: 'VALID', humanReviewed: true });
const rec2 = createCorrespondenceRecord({ projectId: 'p', revision: 0, requirementId: 'R2', discoveryNodeId: 'n2', contractId: 'c1', conditionId: 'cond2', status: 'VALID', humanReviewed: true });
const rec3 = createCorrespondenceRecord({ projectId: 'p', revision: 1, requirementId: 'R3', discoveryNodeId: 'n3', contractId: 'c1', conditionId: 'cond3', status: 'UNRESOLVED', humanReviewed: false });
const evalRes = evaluateCorrespondenceSet([rec1, rec2], 1, ['R1']);
assert.equal(evalRes.ok, true);
assert.equal(evalRes.validCount, 1);
assert.equal(evalRes.staleCount, 1);
const evalUnres = evaluateCorrespondenceSet([rec1, rec2, rec3], 1, ['R1']);
assert.equal(evalUnres.ok, false);
assert.equal(evalUnres.reason, 'CORRESPONDENCE_UNRESOLVED');
const summary = summarizeCorrespondenceCounts([rec1, rec2, rec3], 1);
assert.deepEqual(summary, { total: 3, validCount: 1, staleCount: 1, unresolvedCount: 1 });
console.log(JSON.stringify({ ok: true, summary }));
`,
    'utf8'
  );

  // 4. Perform bounded engineering modification inside isolated candidate copy ONLY
  const addedHelper = `
export function summarizeCorrespondenceCounts(records, activeRevision) {
  if (!Array.isArray(records) || records.length === 0) {
    return { total: 0, validCount: 0, staleCount: 0, unresolvedCount: 0 };
  }
  let validCount = 0;
  let staleCount = 0;
  let unresolvedCount = 0;
  for (const r of records) {
    if (r.revision !== activeRevision || r.status === 'STALE') staleCount++;
    else if (r.status === 'VALID' && r.humanReviewed === true) validCount++;
    else unresolvedCount++;
  }
  return { total: records.length, validCount, staleCount, unresolvedCount };
}
`;
  const modifiedSource = `${originalSource}\n${addedHelper}`;
  fs.writeFileSync(candFile, modifiedSource, 'utf8');
  const finalCandidateManifestDigest = computeCandidateManifestDigest(candRoot, [SOURCE_FILE_REL]);
  const finalSourceSha256 = sha256Text(modifiedSource);
  assert.notEqual(originalCandidateManifestDigest, finalCandidateManifestDigest);

  // 5. Confirm governing repo source file was NEVER modified
  assert.equal(sha256Text(fs.readFileSync(REAL_SOURCE_PATH, 'utf8')), originalSourceSha256);

  // 6. Govern and evaluate the candidate using the authoritative OperationalGovernanceService
  const clock = 200000;
  const svc = new OperationalGovernanceService({
    unifiedStatePath: path.join(govRoot, 'unified.json'),
    authorityStatePath: path.join(govRoot, 'authority.json'),
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: 'stage4.6-ir004-state-key-0123456789abcdef',
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    requireIndependentAuthority: true,
    requireRecursiveGovernance: true,
    approvedScripts: [govVerifyScript],
    clockFn: () => clock,
  });

  const taskSpec = svc.registerRecursiveTask({
    taskId: prospectiveCriteria.taskId,
    intent: prospectiveObjective,
    requirements: prospectiveCriteria.requirements,
    governingRef: { commit: GOVERNING_COMMIT, tag: GOVERNING_ACCEPTANCE_TAG, root: govRoot },
    candidateRoot: candRoot,
    candidateCommit: 'isolated-candidate-copy',
    relativeFiles: [SOURCE_FILE_REL],
    frozenCriteriaDigest,
    requiredRegressionSuites: ['c46-ir-004-verify'],
  });

  svc.initializeProject({
    projectId: 'vg-c46-ir004-demo',
    workspaceRoot: candRoot,
    conversationId: 'c-ir004',
    sessionId: 's-ir004',
    intent: 'Build deterministic portfolio website',
  });
  svc.defineRequirement({ id: 'REQ-IR004-01', title: 'Preserve existing API', spec: 'Preserve semantic-correspondence exports' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: [{ gateId: 'G1', title: 'Node', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node --version' }] });
  svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-IR004-01', mandatory: true }]);
  svc.defineVerificationObligations([{ requirementId: 'REQ-IR004-01', category: 'UNIT' }]);

  const execRes = svc.executeAndRecordLocalAcceptance({ scriptPath: govVerifyScript, conditionId: 'UNIT' });
  assert.equal(execRes.execution.exitCode, 0);

  svc.recordRecursiveVerification({
    source: 'GOVERNING_REFERENCE',
    governingCommit: GOVERNING_COMMIT,
    suiteResults: { 'c46-ir-004-verify': { exitCode: execRes.execution.exitCode, stdoutDigest: execRes.execution.stdoutDigest } },
  });

  const ch = svc.requestAuthorizationChallenge({ action: 'AUTHORIZE_WORK', scope: 'C46_IR_004_EVAL', ttlMs: 60000 });
  const sub = svc.submitIndependentAuthorization({ receipt: signFixtureReceipt({ challenge: ch, receiptId: 'rcpt-c46-ir004', nowMs: clock }) });
  assert.equal(sub.ok, true);

  const evalStatus = svc.getRecursiveGovernanceStatus();
  assert.equal(evalStatus.eligible, true);
  assert.equal(evalStatus.reason, 'RECURSIVE_PROMOTION_ELIGIBLE');
  assert.equal(evalStatus.actualPromoted, false);
  assert.equal(evalStatus.intentType, 'SELF_EVOLUTION_ENGINEERING');

  // Re-confirm governing repo source file remains untouched
  assert.equal(sha256Text(fs.readFileSync(REAL_SOURCE_PATH, 'utf8')), originalSourceSha256);

  console.log(JSON.stringify({
    ok: true,
    obligation: 'C46-IR-004',
    governingCommit: GOVERNING_COMMIT,
    targetFile: SOURCE_FILE_REL,
    originalSourceSha256,
    finalSourceSha256,
    originalCandidateManifestDigest,
    finalCandidateManifestDigest,
    frozenCriteriaDigest,
    specDigest: taskSpec.specDigest,
    verificationExitCode: execRes.execution.exitCode,
    verificationStdout: execRes.execution.stdout.trim(),
    authorizationMode: 'FIXTURE_ED25519_NOT_HUMAN_APPROVAL',
    promotionEligible: evalStatus.eligible,
    promotionReason: evalStatus.reason,
    actualPromoted: evalStatus.actualPromoted,
    governingSourceUnchanged: true,
  }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
