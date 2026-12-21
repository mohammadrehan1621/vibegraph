/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalize } from './authenticated-state.mjs';

export const RECURSIVE_SPEC_VERSION = '1.0';
export const RECURSIVE_SPEC_DOMAIN = 'vibegraph-recursive-governance-v1';

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function normalizeForCompare(p) {
  const resolved = path.resolve(p);
  const real = fs.existsSync(resolved) ? fs.realpathSync(resolved) : resolved;
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

function isInsideOrEqual(parentPath, targetPath) {
  const parent = normalizeForCompare(parentPath);
  const target = normalizeForCompare(targetPath);
  const rel = path.relative(parent, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function assertIsolatedGoverningPath(candidateWorkspaceRoot, targetPath, label = 'GOVERNING_PATH') {
  if (!isNonEmptyString(candidateWorkspaceRoot) || !isNonEmptyString(targetPath)) {
    throw new Error('INVALID_ISOLATION_PATH');
  }
  if (isInsideOrEqual(candidateWorkspaceRoot, targetPath)) {
    throw new Error(`CANDIDATE_WORKSPACE_CONTAINMENT_VIOLATION:${label}`);
  }
  return path.resolve(targetPath);
}

export function validateRecursiveIsolation({
  governingReferenceRoot,
  candidateWorkspaceRoot,
  statePaths = [],
  approvedScripts = [],
}) {
  if (!isNonEmptyString(governingReferenceRoot) || !isNonEmptyString(candidateWorkspaceRoot)) {
    return { ok: false, reason: 'INVALID_ISOLATION_PATH' };
  }
  if (isInsideOrEqual(candidateWorkspaceRoot, governingReferenceRoot) || isInsideOrEqual(governingReferenceRoot, candidateWorkspaceRoot)) {
    return { ok: false, reason: 'OVERLAPPING_GOVERNING_AND_CANDIDATE_ROOTS' };
  }
  try {
    for (const sp of statePaths) {
      assertIsolatedGoverningPath(candidateWorkspaceRoot, sp, 'STATE_PATH');
    }
    for (const sc of approvedScripts) {
      assertIsolatedGoverningPath(candidateWorkspaceRoot, sc, 'APPROVED_SCRIPT');
    }
  } catch (err) {
    return { ok: false, reason: err.message };
  }
  return {
    ok: true,
    governingReferenceRoot: path.resolve(governingReferenceRoot),
    candidateWorkspaceRoot: path.resolve(candidateWorkspaceRoot),
    checkedStatePaths: statePaths.length,
    checkedScripts: approvedScripts.length,
  };
}

export function computeCandidateManifestDigest(candidateRoot, relativeFiles = []) {
  if (!isNonEmptyString(candidateRoot) || !Array.isArray(relativeFiles) || relativeFiles.length === 0) {
    throw new Error('INVALID_CANDIDATE_MANIFEST_INPUT');
  }
  const entries = [...relativeFiles].sort().map((relPath) => {
    if (!isNonEmptyString(relPath) || path.isAbsolute(relPath)) {
      throw new Error(`INVALID_CANDIDATE_RELATIVE_PATH:${relPath}`);
    }
    const full = path.resolve(candidateRoot, relPath);
    if (!isInsideOrEqual(candidateRoot, full)) {
      throw new Error(`CANDIDATE_PATH_TRAVERSAL:${relPath}`);
    }
    if (!fs.existsSync(full)) {
      throw new Error(`CANDIDATE_FILE_MISSING:${relPath}`);
    }
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
    return { file: relPath.replace(/\\/g, '/'), sha256 };
  });
  return crypto.createHash('sha256').update(canonicalize(entries)).digest('hex');
}

export function createRecursiveTaskSpec({
  taskId,
  intent,
  requirements,
  governingRef,
  candidateRef,
  frozenCriteriaDigest,
  requiredRegressionSuites = [],
}) {
  if (!isNonEmptyString(taskId)) throw new Error('INVALID_TASK_ID');
  if (!isNonEmptyString(intent)) throw new Error('INVALID_ENGINEERING_INTENT');
  if (!Array.isArray(requirements) || requirements.length === 0) throw new Error('INVALID_REQUIREMENTS');
  if (!governingRef || !isNonEmptyString(governingRef.commit) || !isNonEmptyString(governingRef.root)) {
    throw new Error('INVALID_GOVERNING_REF');
  }
  if (!candidateRef || !isNonEmptyString(candidateRef.manifestDigest) || !/^[0-9a-f]{64}$/i.test(candidateRef.manifestDigest)) {
    throw new Error('INVALID_CANDIDATE_REF');
  }
  if (!isNonEmptyString(frozenCriteriaDigest) || !/^[0-9a-f]{64}$/i.test(frozenCriteriaDigest)) {
    throw new Error('INVALID_FROZEN_CRITERIA_DIGEST');
  }
  if (governingRef.commit === candidateRef.commit) {
    throw new Error('CIRCULAR_GOVERNING_AND_CANDIDATE_COMMIT');
  }
  const body = {
    version: RECURSIVE_SPEC_VERSION,
    domain: RECURSIVE_SPEC_DOMAIN,
    taskId,
    intentType: 'SELF_EVOLUTION_ENGINEERING',
    intent,
    requirements,
    governingRef: {
      commit: governingRef.commit,
      tag: governingRef.tag || null,
      root: path.resolve(governingRef.root),
    },
    candidateRef: {
      commit: candidateRef.commit || null,
      manifestDigest: candidateRef.manifestDigest,
    },
    frozenCriteriaDigest,
    requiredRegressionSuites: [...requiredRegressionSuites].sort(),
  };
  const specDigest = crypto.createHash('sha256').update(canonicalize(body)).digest('hex');
  return { ...body, specDigest };
}

export function evaluateRecursivePromotion({
  taskSpec,
  actualFrozenCriteriaDigest,
  actualCandidateManifestDigest,
  governingVerification,
  independentAuthValid = false,
}) {
  if (!taskSpec || typeof taskSpec !== 'object' || taskSpec.domain !== RECURSIVE_SPEC_DOMAIN) {
    return { eligible: false, reason: 'INVALID_RECURSIVE_TASK_SPEC' };
  }
  if (actualFrozenCriteriaDigest !== taskSpec.frozenCriteriaDigest) {
    return { eligible: false, reason: 'RETROSPECTIVE_CRITERIA_MUTATION' };
  }
  if (actualCandidateManifestDigest !== taskSpec.candidateRef.manifestDigest) {
    return { eligible: false, reason: 'CANDIDATE_SOURCE_DRIFT' };
  }
  if (!governingVerification || typeof governingVerification !== 'object') {
    return { eligible: false, reason: 'GOVERNING_VERIFICATION_MISSING' };
  }
  if (governingVerification.source !== 'GOVERNING_REFERENCE') {
    return { eligible: false, reason: 'CIRCULAR_SELF_VALIDATION_REJECTED' };
  }
  if (governingVerification.governingCommit !== taskSpec.governingRef.commit) {
    return { eligible: false, reason: 'GOVERNING_REFERENCE_MISMATCH' };
  }
  const results = governingVerification.suiteResults || {};
  const missingOrFailed = [];
  for (const suite of taskSpec.requiredRegressionSuites || []) {
    if (!results[suite] || results[suite].exitCode !== 0) {
      missingOrFailed.push(suite);
    }
  }
  if (missingOrFailed.length > 0) {
    return { eligible: false, reason: 'GOVERNING_REGRESSION_UNSATISFIED', missingOrFailed };
  }
  if (independentAuthValid !== true) {
    return { eligible: false, reason: 'INDEPENDENT_AUTHORIZATION_REQUIRED' };
  }
  return {
    eligible: true,
    reason: 'RECURSIVE_PROMOTION_ELIGIBLE',
    taskId: taskSpec.taskId,
    specDigest: taskSpec.specDigest,
    candidateManifestDigest: actualCandidateManifestDigest,
    governingCommit: taskSpec.governingRef.commit,
  };
}
