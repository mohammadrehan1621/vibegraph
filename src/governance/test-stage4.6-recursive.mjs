/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  computeCandidateManifestDigest,
  createRecursiveTaskSpec,
  evaluateRecursivePromotion,
  validateRecursiveIsolation,
} from './recursive-governance.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s46-b-'));
const govRoot = path.join(root, 'governing');
const candRoot = path.join(root, 'candidate');
const siblingPrefixRoot = path.join(root, 'candidate-extra');
fs.mkdirSync(govRoot, { recursive: true });
fs.mkdirSync(candRoot, { recursive: true });
fs.mkdirSync(siblingPrefixRoot, { recursive: true });

let fixturesPassed = 0;

try {
  // Prepare candidate files
  fs.writeFileSync(path.join(candRoot, 'feature.mjs'), 'export const x = 1;\n', 'utf8');
  fs.writeFileSync(path.join(candRoot, 'check.mjs'), "console.log('cand');\n", 'utf8');
  const govScript = path.join(govRoot, 'verify.mjs');
  fs.writeFileSync(govScript, "console.log('gov');\n", 'utf8');
  const govState = path.join(govRoot, 'unified.json');
  const frozenDigest = crypto.createHash('sha256').update('S46-01..S46-04').digest('hex');

  // 1. S46-01: Valid strict separation accepted
  const isoOk = validateRecursiveIsolation({
    governingReferenceRoot: govRoot,
    candidateWorkspaceRoot: candRoot,
    statePaths: [govState],
    approvedScripts: [govScript],
  });
  assert.equal(isoOk.ok, true);
  fixturesPassed++;

  // 2. S46-01: Overlapping / identical roots rejected
  assert.equal(validateRecursiveIsolation({ governingReferenceRoot: candRoot, candidateWorkspaceRoot: candRoot }).reason, 'OVERLAPPING_GOVERNING_AND_CANDIDATE_ROOTS');
  assert.equal(validateRecursiveIsolation({ governingReferenceRoot: path.join(candRoot, 'sub'), candidateWorkspaceRoot: candRoot }).reason, 'OVERLAPPING_GOVERNING_AND_CANDIDATE_ROOTS');
  fixturesPassed++;

  // 3. S46-01: Candidate-resident script and state path rejected
  assert.match(
    validateRecursiveIsolation({ governingReferenceRoot: govRoot, candidateWorkspaceRoot: candRoot, approvedScripts: [path.join(candRoot, 'check.mjs')] }).reason,
    /CANDIDATE_WORKSPACE_CONTAINMENT_VIOLATION:APPROVED_SCRIPT/
  );
  assert.match(
    validateRecursiveIsolation({ governingReferenceRoot: govRoot, candidateWorkspaceRoot: candRoot, statePaths: [path.join(candRoot, 'unified.json')] }).reason,
    /CANDIDATE_WORKSPACE_CONTAINMENT_VIOLATION:STATE_PATH/
  );
  fixturesPassed++;

  // 4. S46-01: Sibling directory sharing name prefix is NOT falsely blocked
  const isoPrefix = validateRecursiveIsolation({
    governingReferenceRoot: siblingPrefixRoot,
    candidateWorkspaceRoot: candRoot,
    approvedScripts: [path.join(siblingPrefixRoot, 'verify.mjs')],
  });
  assert.equal(isoPrefix.ok, true);
  fixturesPassed++;

  // 5. S46-02: Non-website VibeGraph engineering intent compiles cleanly into recursive task spec
  const candDigest = computeCandidateManifestDigest(candRoot, ['feature.mjs']);
  const taskSpec = createRecursiveTaskSpec({
    taskId: 'VG-S46-TASK-1',
    intent: 'Harden VibeGraph recursive governance separation of authority',
    requirements: ['REQ-S46-01', 'REQ-S46-02'],
    governingRef: { commit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d', tag: 'vibegraph-phase4.5-bounded-accepted-v1', root: govRoot },
    candidateRef: { commit: 'cand-commit-001', manifestDigest: candDigest },
    frozenCriteriaDigest: frozenDigest,
    requiredRegressionSuites: ['stage4.1', 'stage4.2', 'stage4.3', 'stage4.4', 'stage4.5'],
  });
  assert.equal(taskSpec.intentType, 'SELF_EVOLUTION_ENGINEERING');
  assert.match(taskSpec.specDigest, /^[0-9a-f]{64}$/);
  fixturesPassed++;

  // 6. S46-02: Circular governing/candidate commit rejected
  assert.throws(() => createRecursiveTaskSpec({
    taskId: 'VG-CIRC',
    intent: 'Self govern same commit',
    requirements: ['REQ-1'],
    governingRef: { commit: 'same-sha', root: govRoot },
    candidateRef: { commit: 'same-sha', manifestDigest: candDigest },
    frozenCriteriaDigest: frozenDigest,
  }), /CIRCULAR_GOVERNING_AND_CANDIDATE_COMMIT/);
  fixturesPassed++;

  // 7. S46-02: Path traversal in candidate manifest rejected
  assert.throws(() => computeCandidateManifestDigest(candRoot, ['../governing/verify.mjs']), /CANDIDATE_PATH_TRAVERSAL/);
  fixturesPassed++;

  const allSuitesPass = {
    source: 'GOVERNING_REFERENCE',
    governingCommit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d',
    suiteResults: {
      'stage4.1': { exitCode: 0 },
      'stage4.2': { exitCode: 0 },
      'stage4.3': { exitCode: 0 },
      'stage4.4': { exitCode: 0 },
      'stage4.5': { exitCode: 0 },
    },
  };

  // 8. S46-03: Valid non-circular recursive promotion eligible when all checks and independent auth pass
  const promoOk = evaluateRecursivePromotion({
    taskSpec,
    actualFrozenCriteriaDigest: frozenDigest,
    actualCandidateManifestDigest: candDigest,
    governingVerification: allSuitesPass,
    independentAuthValid: true,
  });
  assert.equal(promoOk.eligible, true);
  assert.equal(promoOk.reason, 'RECURSIVE_PROMOTION_ELIGIBLE');
  fixturesPassed++;

  // 9. S46-03: Retrospective criteria mutation rejected
  assert.equal(
    evaluateRecursivePromotion({
      taskSpec,
      actualFrozenCriteriaDigest: '0'.repeat(64),
      actualCandidateManifestDigest: candDigest,
      governingVerification: allSuitesPass,
      independentAuthValid: true,
    }).reason,
    'RETROSPECTIVE_CRITERIA_MUTATION'
  );
  fixturesPassed++;

  // 10. S46-02: Candidate source drift detected and rejected
  fs.writeFileSync(path.join(candRoot, 'feature.mjs'), 'export const x = 2;\n', 'utf8');
  const driftedDigest = computeCandidateManifestDigest(candRoot, ['feature.mjs']);
  assert.equal(
    evaluateRecursivePromotion({
      taskSpec,
      actualFrozenCriteriaDigest: frozenDigest,
      actualCandidateManifestDigest: driftedDigest,
      governingVerification: allSuitesPass,
      independentAuthValid: true,
    }).reason,
    'CANDIDATE_SOURCE_DRIFT'
  );
  fixturesPassed++;

  // 11. S46-03: Circular self-claim rejected
  assert.equal(
    evaluateRecursivePromotion({
      taskSpec,
      actualFrozenCriteriaDigest: frozenDigest,
      actualCandidateManifestDigest: candDigest,
      governingVerification: { ...allSuitesPass, source: 'CANDIDATE_SELF_CLAIM' },
      independentAuthValid: true,
    }).reason,
    'CIRCULAR_SELF_VALIDATION_REJECTED'
  );
  fixturesPassed++;

  // 12. S46-03: Missing/failed governing regression suite rejected
  assert.equal(
    evaluateRecursivePromotion({
      taskSpec,
      actualFrozenCriteriaDigest: frozenDigest,
      actualCandidateManifestDigest: candDigest,
      governingVerification: {
        ...allSuitesPass,
        suiteResults: { ...allSuitesPass.suiteResults, 'stage4.5': { exitCode: 1 } },
      },
      independentAuthValid: true,
    }).reason,
    'GOVERNING_REGRESSION_UNSATISFIED'
  );
  fixturesPassed++;

  // 13. S46-04: Missing independent authorization rejected
  assert.equal(
    evaluateRecursivePromotion({
      taskSpec,
      actualFrozenCriteriaDigest: frozenDigest,
      actualCandidateManifestDigest: candDigest,
      governingVerification: allSuitesPass,
      independentAuthValid: false,
    }).reason,
    'INDEPENDENT_AUTHORIZATION_REQUIRED'
  );
  fixturesPassed++;

  console.log(JSON.stringify({ ok: true, milestone: '4.6-B', fixturesPassed }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
