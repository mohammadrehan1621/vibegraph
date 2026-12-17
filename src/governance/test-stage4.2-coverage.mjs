/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import { evaluateVerificationCoverage } from './verification-coverage.mjs';

// 1. Undefined mandatory obligations rejected
assert.equal(evaluateVerificationCoverage({ obligations: [], receipts: [], activeRevision: 1 }).reason, 'UNDEFINED_MANDATORY_OBLIGATIONS');

const obligations = [
  { requirementId: 'REQ-1', category: 'UNIT' },
  { requirementId: 'REQ-1', category: 'INTEGRATION' },
  { requirementId: 'REQ-1', category: 'PERF', mandatory: false },
];

// 2. Passing execution with incomplete coverage
const inc = evaluateVerificationCoverage({
  obligations,
  receipts: [{ requirementId: 'REQ-1', category: 'UNIT', revision: 1, passed: true }],
  activeRevision: 1,
});
assert.equal(inc.ok, false);
assert.equal(inc.reason, 'UNCOVERED_MANDATORY_OBLIGATIONS');
assert.equal(inc.diagnosticPercent, 50);

// 3. Duplicate receipts do not artificially cover missing category
const dup = evaluateVerificationCoverage({
  obligations,
  receipts: [
    { requirementId: 'REQ-1', category: 'UNIT', revision: 1, passed: true },
    { requirementId: 'REQ-1', category: 'UNIT', revision: 1, passed: true },
  ],
  activeRevision: 1,
});
assert.equal(dup.ok, false);
assert.equal(dup.covered.length, 1);

// 4. Failed receipt does not satisfy obligation
const failRec = evaluateVerificationCoverage({
  obligations,
  receipts: [
    { requirementId: 'REQ-1', category: 'UNIT', revision: 1, passed: true },
    { requirementId: 'REQ-1', category: 'INTEGRATION', revision: 1, passed: false },
  ],
  activeRevision: 1,
});
assert.equal(failRec.ok, false);

// 5. Stale revision receipt does not satisfy activeRevision=2
const stale = evaluateVerificationCoverage({
  obligations,
  receipts: [
    { requirementId: 'REQ-1', category: 'UNIT', revision: 1, passed: true },
    { requirementId: 'REQ-1', category: 'INTEGRATION', revision: 1, passed: true },
  ],
  activeRevision: 2,
});
assert.equal(stale.ok, false);

// 6. Ambiguous evidence rejected
const amb = evaluateVerificationCoverage({
  obligations,
  receipts: [
    { requirementId: 'REQ-1', category: 'UNIT', revision: 2, passed: true },
    { requirementId: 'REQ-1', category: 'INTEGRATION', revision: 2, passed: true, ambiguous: true },
  ],
  activeRevision: 2,
});
assert.equal(amb.ok, false);

// 7. Complete mandatory coverage (optional PERF omitted) + deterministic repeat
const fullInput = {
  obligations,
  receipts: [
    { requirementId: 'REQ-1', category: 'UNIT', revision: 2, passed: true },
    { requirementId: 'REQ-1', category: 'INTEGRATION', revision: 2, passed: true },
  ],
  activeRevision: 2,
  optionalCategories: ['PERF'],
};
const r1 = evaluateVerificationCoverage(fullInput);
const r2 = evaluateVerificationCoverage(fullInput);
assert.equal(r1.ok, true);
assert.equal(r1.diagnosticPercent, 100);
assert.deepEqual(r1, r2);

console.log(JSON.stringify({ ok: true, milestone: '4.2-B', fixturesPassed: 7, deterministic: true }, null, 2));
