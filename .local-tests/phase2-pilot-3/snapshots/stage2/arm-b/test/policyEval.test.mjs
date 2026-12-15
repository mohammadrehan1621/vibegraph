import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePolicy, summarizeAudit } from '../src/policyEval.mjs';

describe('evaluatePolicy', () => {
  const sampleRules = [
    { id: 'r-allow-admin', effect: 'ALLOW', field: 'role', equals: 'admin' },
    { id: 'r-deny-suspended', effect: 'DENY', field: 'suspended', equals: true },
  ];

  it('returns true when an ALLOW rule matches the context', () => {
    assert.equal(evaluatePolicy(sampleRules, { role: 'admin', suspended: false }), true);
  });

  it('preserves Stage 1 behavior when denyOverridesAllow is omitted or false', () => {
    assert.equal(evaluatePolicy(sampleRules, { role: 'admin', suspended: true }), true);
    assert.equal(evaluatePolicy(sampleRules, { role: 'admin', suspended: true }, { denyOverridesAllow: false }), true);
  });

  it('returns false when denyOverridesAllow is true and a DENY rule matches', () => {
    assert.equal(evaluatePolicy(sampleRules, { role: 'admin', suspended: true }, { denyOverridesAllow: true }), false);
    assert.equal(evaluatePolicy(sampleRules, { role: 'admin', suspended: false }, { denyOverridesAllow: true }), true);
  });

  it('returns false by default when no ALLOW rule matches', () => {
    assert.equal(evaluatePolicy(sampleRules, { role: 'guest', suspended: false }), false);
    assert.equal(evaluatePolicy([], { role: 'admin' }), false);
  });

  it('rejects non-array rules', () => {
    assert.throws(() => evaluatePolicy('bad', {}), /rules/i);
    assert.throws(() => evaluatePolicy(null, {}), /rules/i);
    assert.throws(() => evaluatePolicy({}, {}), /rules/i);
  });

  it('rejects non-object, null, or array context', () => {
    assert.throws(() => evaluatePolicy(sampleRules, null), /context/i);
    assert.throws(() => evaluatePolicy(sampleRules, []), /context/i);
    assert.throws(() => evaluatePolicy(sampleRules, 'invalid'), /context/i);
    assert.throws(() => evaluatePolicy(sampleRules, 42), /context/i);
  });
});

describe('summarizeAudit', () => {
  it('computes totals and deterministically sorted unique ruleIds', () => {
    const events = [
      { ruleId: 'r-b', allowed: true },
      { ruleId: 'r-a', allowed: false },
      { ruleId: 'r-b', allowed: true },
      { ruleId: 'r-c', allowed: false },
    ];
    assert.deepEqual(summarizeAudit(events), {
      total: 4,
      allowed: 2,
      denied: 2,
      ruleIds: ['r-a', 'r-b', 'r-c'],
    });
  });

  it('handles empty event lists', () => {
    assert.deepEqual(summarizeAudit([]), {
      total: 0,
      allowed: 0,
      denied: 0,
      ruleIds: [],
    });
  });

  it('rejects non-array events', () => {
    assert.throws(() => summarizeAudit(null), /events/i);
    assert.throws(() => summarizeAudit({}), /events/i);
  });
});
