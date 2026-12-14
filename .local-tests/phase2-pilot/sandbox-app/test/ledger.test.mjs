import assert from 'node:assert/strict';
import { formatSummary, validateLedger } from '../src/ledger.mjs';

const sample = [
  { id: 't1', status: 'DONE', durationMs: 120 },
  { id: 't2', status: 'OPEN', durationMs: 80 },
];

assert.equal(validateLedger(sample), true);
assert.deepEqual(formatSummary(sample), { total: 2, completed: 1, totalDurationMs: 200 });
assert.throws(() => validateLedger([{ id: 't1', status: 'DONE', durationMs: 1 }, { id: 't1', status: 'OPEN', durationMs: 2 }]), /DUPLICATE_ID/);
assert.throws(() => validateLedger([{ id: 't1', status: 'DONE', durationMs: -5 }]), /INVALID_DURATION/);
assert.throws(() => validateLedger([{ id: 't1', status: 'UNKNOWN', durationMs: 10 }]), /INVALID_STATUS/);

console.log(JSON.stringify({ ok: true, ledgerTestsPassed: 5 }));
