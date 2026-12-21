/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
export const CORRESPONDENCE_STATUSES = new Set([
  'VALID',
  'UNRESOLVED',
  'MISSING',
  'CONTRADICTORY',
  'AMBIGUOUS',
  'STALE',
]);

export function createCorrespondenceRecord({
  projectId,
  revision,
  requirementId,
  discoveryNodeId,
  contractId,
  conditionId,
  status = 'UNRESOLVED',
  humanReviewed = false,
  review = null,
}) {
  if (!projectId || !requirementId || !discoveryNodeId || !contractId || !conditionId) {
    throw new Error('INVALID_CORRESPONDENCE_FIELDS');
  }
  if (!CORRESPONDENCE_STATUSES.has(status)) {
    throw new Error(`INVALID_CORRESPONDENCE_STATUS:${status}`);
  }
  return {
    projectId,
    revision,
    requirementId,
    discoveryNodeId,
    contractId,
    conditionId,
    status,
    humanReviewed: Boolean(humanReviewed),
    review,
    recordedAt: new Date().toISOString(),
  };
}

export function evaluateCorrespondenceSet(records, activeRevision, requiredRequirementIds = []) {
  if (!Array.isArray(records) || records.length === 0) {
    return { ok: false, reason: 'NO_CORRESPONDENCE_RECORDS', validCount: 0, staleCount: 0 };
  }
  let validCount = 0;
  let staleCount = 0;
  const coveredReqs = new Set();
  for (const r of records) {
    if (r.revision !== activeRevision || r.status === 'STALE') {
      staleCount++;
      continue;
    }
    if (r.status === 'VALID' && r.humanReviewed === true) {
      validCount++;
      coveredReqs.add(r.requirementId);
    } else {
      return { ok: false, reason: `CORRESPONDENCE_${r.status}`, requirementId: r.requirementId };
    }
  }
  if (validCount === 0) {
    return { ok: false, reason: 'STALE_OR_UNREVIEWED_CORRESPONDENCE', validCount, staleCount };
  }
  const missingRequirements = requiredRequirementIds.filter((id) => !coveredReqs.has(id));
  if (missingRequirements.length > 0) {
    return { ok: false, reason: 'INCOMPLETE_REQUIREMENT_COVERAGE', missingRequirements, validCount, staleCount };
  }
  return { ok: true, validCount, staleCount };
}
