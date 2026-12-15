import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { createDefaultContradictionRegistry } from '../phase2-p2.4/p2_4-contradiction-engine.mjs';
import {
  assessSessionReadiness,
  bindOfflinePipeline,
  compileSessionContract,
  confirmRequirement,
  createMultiTurnSession,
  exportPersistedSession,
  replayPersistedSession,
  reviseRequirement,
} from '../phase2-p2.4/p2_4-multiturn-engine.mjs';

export const PINNED_ACCEPTANCE_HASHES = Object.freeze({
  STAGE_1: '3EA1C10DDB8D17EC0125F0839F67F2F5F9B9537CA77434D15533DC490DBE877A',
  STAGE_2: '4526C2E0036EE1A449428F2B5B6A7E039B4D64CBAECCFD9FCC6B44527AA1D63B',
  STAGE_2_REGRESSION: '40B5018AB49EF7B43AB588FC6C33102E847523CFD330D41D4F22DA3FC59DE0AC',
});

function sha256File(absPath) {
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) return null;
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex').toUpperCase();
}

function collectDeliverableHashes(targetDir) {
  const files = ['src/policyEval.mjs', 'test/policyEval.test.mjs', 'README.md', 'MANIFEST.sha256'];
  const out = {};
  for (const rel of files) {
    out[rel] = sha256File(path.join(targetDir, rel));
  }
  return out;
}

function assertAllDeliverablesPresent(hashes) {
  for (const [rel, h] of Object.entries(hashes || {})) {
    if (typeof h !== 'string' || !/^[A-F0-9]{64}$/.test(h)) {
      throw new Error(`MISSING_DELIVERABLE_HASHES_REJECTED: missing or null hash for '${rel}'`);
    }
  }
}

function computeRequirementDigest(node) {
  return sha256Hex(JSON.stringify({
    nodeId: node.nodeId,
    value: node.value,
    dependsOn: [...(node.dependsOn || [])].sort(),
  }));
}

function computeEvidenceDigest(rec) {
  const { evidenceDigest: _omit, ...rest } = rec;
  return sha256Hex(JSON.stringify(rest));
}

export function restorePersistedSessionForContinuation(persistedJsonOrObj) {
  const persisted = typeof persistedJsonOrObj === 'string'
    ? JSON.parse(persistedJsonOrObj)
    : persistedJsonOrObj;
  const registry = createDefaultContradictionRegistry();
  const res = replayPersistedSession(persisted, { contradictionRegistry: registry });
  res.replayedSession.contradictionRegistry = registry;
  res.replayedSession.acceptanceEvidence = structuredClone(persisted.acceptanceEvidence || {});
  return {
    session: res.replayedSession,
    sameSessionId: res.replayedSession.sessionId === persisted.sessionId,
    revisionCount: res.replayedSession.revisions.length,
    revisionHashesMatch: res.revisionHashesMatch,
  };
}

export function exportPilot3Session(session) {
  const base = exportPersistedSession(session);
  return {
    ...base,
    acceptanceEvidence: structuredClone(session.acceptanceEvidence || {}),
  };
}

export function verifyAndRecordAcceptance(session, { nodeId, stage, acceptanceScriptPath, targetDir }) {
  if (!session || !session.graph) throw new Error('INVALID_SESSION');
  const pinnedHash = PINNED_ACCEPTANCE_HASHES[stage];
  if (!pinnedHash) throw new Error(`INVALID_STAGE: ${stage}`);
  const node = session.graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`UNKNOWN_NODE: ${nodeId}`);
  const absScript = path.resolve(acceptanceScriptPath);
  const absTarget = path.resolve(targetDir);
  const scriptHash = sha256File(absScript);
  if (!scriptHash) throw new Error(`MISSING_ACCEPTANCE_SCRIPT: ${absScript}`);
  if (scriptHash !== pinnedHash) {
    throw new Error(`UNAPPROVED_OR_MODIFIED_ACCEPTANCE_SUITE_REJECTED: script hash '${scriptHash}' does not match pinned '${stage}' hash`);
  }

  const preHashes = collectDeliverableHashes(absTarget);
  assertAllDeliverablesPresent(preHashes);

  let exitCode = 0;
  let stdout = '';
  let stderr = '';
  let passed = false;
  try {
    stdout = execFileSync(process.execPath, [absScript, absTarget], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const parsed = JSON.parse(stdout);
    passed = parsed.ok === true;
  } catch (err) {
    exitCode = err.status ?? 1;
    stdout = (err.stdout || '').toString().trim();
    stderr = (err.stderr || err.message || '').toString().trim();
  }

  const postHashes = collectDeliverableHashes(absTarget);
  if (JSON.stringify(preHashes) !== JSON.stringify(postHashes)) {
    throw new Error('IMPLEMENTATION_MODIFIED_DURING_ACCEPTANCE_EXECUTION');
  }

  const record = {
    executionId: `exec-${crypto.randomUUID()}`,
    sessionId: session.sessionId,
    nodeId,
    nodeRevision: node.lastModifiedRevision,
    requirementDigest: computeRequirementDigest(node),
    stage,
    acceptanceScriptPath: absScript,
    acceptanceScriptHash: scriptHash,
    targetDir: absTarget,
    deliverableHashes: postHashes,
    exitCode,
    passed,
    stdout,
    stderr,
    outputHash: sha256Hex(`${stdout}\n---\n${stderr}`),
    trustBoundaryNote: 'Cooperative same-user SHA-256 evidence binding; not cryptographic authentication against same-OS-identity tampering.',
  };
  record.evidenceDigest = computeEvidenceDigest(record);

  if (!session.acceptanceEvidence) session.acceptanceEvidence = {};
  if (!session.acceptanceEvidence[nodeId] || Array.isArray(session.acceptanceEvidence[nodeId])) {
    session.acceptanceEvidence[nodeId] = {};
  }
  if (!Array.isArray(session.acceptanceEvidence[nodeId][stage])) {
    session.acceptanceEvidence[nodeId][stage] = [];
  }
  session.acceptanceEvidence[nodeId][stage].push(record);
  return record;
}

export const REQUIRED_STAGES_BY_PHASE = Object.freeze({
  STAGE_1: Object.freeze(['STAGE_1']),
  STAGE_2: Object.freeze(['STAGE_1', 'STAGE_2', 'STAGE_2_REGRESSION']),
});

export function validateBoundEvidence(session, evidence, { nodeId, expectedStage, expectedTargetDir } = {}) {
  if (!expectedStage || !expectedTargetDir) {
    throw new Error('MISSING_MANDATORY_VERIFICATION_CONSTRAINTS: expectedStage and expectedTargetDir are required');
  }
  const pinnedHash = PINNED_ACCEPTANCE_HASHES[expectedStage];
  if (!pinnedHash) {
    throw new Error(`MISSING_MANDATORY_VERIFICATION_CONSTRAINTS: no pinned acceptance hash for stage '${expectedStage}'`);
  }
  if (!evidence || typeof evidence !== 'object' || !evidence.executionId || !evidence.evidenceDigest || !evidence.deliverableHashes) {
    throw new Error('FABRICATED_OR_UNVERIFIED_EVIDENCE_REJECTED: missing execution-bound evidence fields');
  }
  if (computeEvidenceDigest(evidence) !== evidence.evidenceDigest) {
    throw new Error('TAMPERED_EVIDENCE_DIGEST_REJECTED');
  }
  if (evidence.sessionId !== session.sessionId) {
    throw new Error(`CROSS_SESSION_EVIDENCE_REJECTED: evidence belongs to '${evidence.sessionId}', expected '${session.sessionId}'`);
  }
  if (evidence.nodeId !== nodeId) {
    throw new Error(`NODE_MISMATCH_EVIDENCE_REJECTED: expected '${nodeId}', got '${evidence.nodeId}'`);
  }
  if (path.resolve(evidence.targetDir) !== path.resolve(expectedTargetDir)) {
    throw new Error(`WRONG_TARGET_DIR_REJECTED: expected '${path.resolve(expectedTargetDir)}', got '${path.resolve(evidence.targetDir)}'`);
  }
  const node = session.graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`UNKNOWN_NODE: ${nodeId}`);
  if ((evidence.nodeRevision !== node.lastModifiedRevision && evidence.confirmedRevision !== node.lastModifiedRevision) || evidence.requirementDigest !== computeRequirementDigest(node)) {
    throw new Error(`STALE_REQUIREMENT_EVIDENCE_REJECTED: '${nodeId}' changed since evidence capture`);
  }
  if (evidence.stage !== expectedStage) {
    throw new Error(`WRONG_STAGE_OR_SUITE_EVIDENCE_REJECTED: expected stage '${expectedStage}', got '${evidence.stage}'`);
  }
  if (evidence.acceptanceScriptHash !== pinnedHash) {
    throw new Error('UNAPPROVED_OR_MODIFIED_ACCEPTANCE_SUITE_REJECTED: acceptanceScriptHash does not match pinned suite hash');
  }
  assertAllDeliverablesPresent(evidence.deliverableHashes);
  const liveDeliverables = collectDeliverableHashes(evidence.targetDir);
  if (JSON.stringify(liveDeliverables) !== JSON.stringify(evidence.deliverableHashes)) {
    throw new Error('MODIFIED_IMPLEMENTATION_EVIDENCE_REJECTED: target deliverables changed after acceptance execution');
  }
  if (evidence.exitCode !== 0 || evidence.passed !== true) {
    throw new Error(`ACCEPTANCE_EXECUTION_FAILED: exitCode=${evidence.exitCode}`);
  }
  return true;
}

export function validateCompositeEvidence(session, { nodeId, expectedStage, expectedTargetDir } = {}) {
  if (!expectedStage || !expectedTargetDir) {
    throw new Error('MISSING_MANDATORY_VERIFICATION_CONSTRAINTS: expectedStage and expectedTargetDir are required');
  }
  const requiredStages = REQUIRED_STAGES_BY_PHASE[expectedStage];
  if (!requiredStages) {
    throw new Error(`MISSING_MANDATORY_VERIFICATION_CONSTRAINTS: no required stages for '${expectedStage}'`);
  }
  const byStage = session.acceptanceEvidence?.[nodeId];
  if (!byStage || typeof byStage !== 'object') {
    throw new Error('NO_BOUND_ACCEPTANCE_EVIDENCE');
  }

  let referenceHashes = null;
  const validatedRecords = {};
  for (const st of requiredStages) {
    const records = Array.isArray(byStage[st]) ? byStage[st] : [];
    if (records.length === 0) {
      throw new Error(`MISSING_MANDATORY_STAGE_EVIDENCE: missing '${st}' evidence for '${nodeId}'`);
    }
    const latest = records[records.length - 1];
    validateBoundEvidence(session, latest, { nodeId, expectedStage: st, expectedTargetDir });
    const hJson = JSON.stringify(latest.deliverableHashes);
    if (referenceHashes === null) {
      referenceHashes = hJson;
    } else if (referenceHashes !== hJson) {
      throw new Error(`MISMATCHED_IMPLEMENTATION_HASHES_ACROSS_SUITES: '${st}' deliverableHashes differ from other mandatory suites`);
    }
    validatedRecords[st] = latest;
  }
  return validatedRecords;
}

export function confirmRequirementWithAcceptance(session, { nodeId, evidence, expectedStage, expectedTargetDir, operatorId = 'operator-1', confirmationMode = 'SCRIPTED_DEMO' }) {
  validateBoundEvidence(session, evidence, { nodeId, expectedStage, expectedTargetDir });
  const composite = expectedStage === 'STAGE_2'
    ? validateCompositeEvidence(session, { nodeId, expectedStage: 'STAGE_2', expectedTargetDir })
    : { [expectedStage]: evidence };

  const res = confirmRequirement(session, {
    nodeId,
    operatorId,
    confirmationMode,
    rationale: `Verified by bound acceptance execution ${evidence.executionId} (stage=${evidence.stage}, outputHash=${evidence.outputHash})`,
  });
  const updatedNode = session.graph.nodes.find((n) => n.nodeId === nodeId);
  for (const rec of Object.values(composite)) {
    rec.confirmedRevision = updatedNode.lastModifiedRevision;
    rec.evidenceDigest = computeEvidenceDigest(rec);
  }
  return res;
}

export function assessThreeLayerStatus(session, compiled, dryRun, { acceptanceNodeId = 'req-accept', expectedStage, expectedTargetDir } = {}) {
  if (!expectedStage || !expectedTargetDir) {
    throw new Error('MISSING_MANDATORY_VERIFICATION_CONSTRAINTS: expectedStage and expectedTargetDir are required');
  }
  const reqReady = assessSessionReadiness(session);
  let verifiedSoftwareAcceptance = false;
  let acceptanceRejectionReason = null;
  const node = session.graph.nodes.find((n) => n.nodeId === acceptanceNodeId);

  if (!node || node.status !== 'CONFIRMED') {
    acceptanceRejectionReason = 'ACCEPTANCE_NODE_NOT_CONFIRMED';
  } else {
    try {
      validateCompositeEvidence(session, { nodeId: acceptanceNodeId, expectedStage, expectedTargetDir });
      verifiedSoftwareAcceptance = true;
    } catch (err) {
      acceptanceRejectionReason = err.message;
    }
  }

  return {
    requirementReadiness: reqReady.classification,
    simulatedExecutionReadiness: dryRun ? dryRun.assessDryRunCompletion().classification : 'NOT_BOUND',
    actualVerifiedComplete: false,
    verifiedSoftwareAcceptance,
    acceptanceRejectionReason,
    contractHash: compiled?.contractHash ?? null,
  };
}

export {
  assessSessionReadiness,
  bindOfflinePipeline,
  compileSessionContract,
  confirmRequirement,
  createMultiTurnSession,
  reviseRequirement,
};
