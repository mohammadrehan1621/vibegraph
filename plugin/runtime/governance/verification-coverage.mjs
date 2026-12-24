/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
export function evaluateVerificationCoverage({
  obligations,
  receipts = [],
  activeRevision,
  optionalCategories = [],
}) {
  if (!Array.isArray(obligations) || obligations.length === 0) {
    return {
      ok: false,
      reason: 'UNDEFINED_MANDATORY_OBLIGATIONS',
      covered: [],
      uncovered: [],
      diagnosticPercent: 0,
    };
  }

  const optionalSet = new Set(optionalCategories);
  const mandatory = obligations.filter((o) => o && o.mandatory !== false && !optionalSet.has(o.category));
  if (mandatory.length === 0) {
    return {
      ok: false,
      reason: 'NO_MANDATORY_OBLIGATIONS_DEFINED',
      covered: [],
      uncovered: [],
      diagnosticPercent: 0,
    };
  }

  const covered = [];
  const uncovered = [];
  const seenKeys = new Set();

  for (const ob of mandatory) {
    const key = `${ob.requirementId}::${ob.category}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const matching = receipts.filter(
      (r) =>
        r &&
        r.requirementId === ob.requirementId &&
        r.category === ob.category &&
        r.revision === activeRevision &&
        r.passed === true
    );

    if (matching.length > 0 && matching.some((m) => m.ambiguous === true)) {
      uncovered.push({ ...ob, reason: 'AMBIGUOUS_EVIDENCE' });
    } else if (matching.length > 0) {
      covered.push({ ...ob, receiptCount: matching.length });
    } else {
      uncovered.push({ ...ob, reason: 'MISSING_OR_STALE_OR_FAILED_RECEIPT' });
    }
  }

  const diagnosticPercent = Math.round((covered.length / seenKeys.size) * 100);
  if (uncovered.length > 0) {
    return {
      ok: false,
      reason: 'UNCOVERED_MANDATORY_OBLIGATIONS',
      covered,
      uncovered,
      diagnosticPercent,
    };
  }

  return {
    ok: true,
    reason: 'ALL_MANDATORY_OBLIGATIONS_COVERED',
    covered,
    uncovered: [],
    diagnosticPercent,
  };
}
