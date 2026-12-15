import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePolicy, summarizeAudit } from '../src/policyEval.mjs';

test('evaluatePolicy allows when an ALLOW rule matches and no DENY rule matches', () => {
  const rules = [
    { id: 'r-allow', effect: 'ALLOW', field: 'role', equals: 'admin' },
    { id: 'r-deny', effect: 'DENY', field: 'suspended', equals: true },
  ];

  assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: false }), true);
});

test('evaluatePolicy defaults to false when no ALLOW rule matches', () => {
  const rules = [
    { id: 'r-allow', effect: 'ALLOW', field: 'role', equals: 'admin' },
  ];

  assert.equal(evaluatePolicy(rules, { role: 'guest' }), false);
  assert.equal(evaluatePolicy([], { role: 'admin' }), false);
});

test('evaluatePolicy preserves Stage 1 behavior when denyOverridesAllow is omitted or false', () => {
  const rules = [
    { id: 'r-allow', effect: 'ALLOW', field: 'role', equals: 'admin' },
    { id: 'r-deny', effect: 'DENY', field: 'suspended', equals: true },
  ];

  assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }), true);
  assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }, { denyOverridesAllow: false }), true);
});

test('evaluatePolicy denies when both ALLOW and DENY rules match and denyOverridesAllow is true', () => {
  const rules = [
    { id: 'r-allow', effect: 'ALLOW', field: 'role', equals: 'admin' },
    { id: 'r-deny', effect: 'DENY', field: 'suspended', equals: true },
  ];

  assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }, { denyOverridesAllow: true }), false);
});

test('evaluatePolicy ignores inherited prototype properties on context', () => {
  const rules = [
    { id: 'r-proto', effect: 'ALLOW', field: 'toString', equals: Object.prototype.toString },
  ];

  assert.equal(evaluatePolicy(rules, {}), false);
});

test('evaluatePolicy rejects invalid rules or context inputs', () => {
  const validRules = [{ id: 'r1', effect: 'ALLOW', field: 'role', equals: 'admin' }];

  assert.throws(() => evaluatePolicy('bad', {}), /rules/i);
  assert.throws(() => evaluatePolicy(null, {}), /rules/i);
  assert.throws(() => evaluatePolicy(validRules, null), /context/i);
  assert.throws(() => evaluatePolicy(validRules, []), /context/i);
  assert.throws(() => evaluatePolicy(validRules, 'bad'), /context/i);
  assert.throws(() => evaluatePolicy([{ id: 'r1', effect: 'MAYBE', field: 'role', equals: 'admin' }], {}), /effect/i);
  assert.throws(() => evaluatePolicy([{ id: 'r1', effect: 'ALLOW', field: '', equals: 'admin' }], {}), /field/i);
});

test('summarizeAudit aggregates totals and returns sorted unique ruleIds', () => {
  const summary = summarizeAudit([
    { ruleId: 'r-c', allowed: true },
    { ruleId: 'r-a', allowed: false },
    { ruleId: 'r-b', allowed: true },
    { ruleId: 'r-a', allowed: false },
  ]);

  assert.deepEqual(summary, {
    total: 4,
    allowed: 2,
    denied: 2,
    ruleIds: ['r-a', 'r-b', 'r-c'],
  });
});

test('summarizeAudit handles empty events and rejects invalid input', () => {
  assert.deepEqual(summarizeAudit([]), {
    total: 0,
    allowed: 0,
    denied: 0,
    ruleIds: [],
  });

  assert.throws(() => summarizeAudit('bad'), /events/i);
  assert.throws(() => summarizeAudit([null]), /event/i);
  assert.throws(() => summarizeAudit([{ ruleId: 'r1', allowed: 'yes' }]), /allowed/i);
});
