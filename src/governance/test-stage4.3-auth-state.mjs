/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { signStateEnvelope, verifyStateEnvelope } from './authenticated-state.mjs';

const TEST_KEY = 'test-only-state-auth-key-not-for-production';
let executedCount = 0;
function runFixture(fn) {
  fn();
  executedCount++;
}

// 1. RFC 4231 Test Case 2 reference vector
runFixture(() => {
  const rfcMac = crypto.createHmac('sha256', 'Jefe').update('what do ya want for nothing?').digest('hex');
  assert.equal(rfcMac, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
});

const env = signStateEnvelope({ projectId: 'proj-1', revision: 2, sequence: 5, payload: { b: 2, a: 1 }, stateAuthKey: TEST_KEY });

// 2. Valid envelope signs and verifies (S43-01)
runFixture(() => {
  const vOk = verifyStateEnvelope({ envelope: env, stateAuthKey: TEST_KEY, expectedProjectId: 'proj-1' });
  assert.equal(vOk.ok, true);
  assert.equal(vOk.revision, 2);
});

// 3. Payload & metadata tampering rejected (S43-02)
runFixture(() => {
  assert.equal(verifyStateEnvelope({ envelope: { ...env, payload: { b: 999, a: 1 } }, stateAuthKey: TEST_KEY }).reason, 'AUTHENTICATED_STATE_INVALID');
  assert.equal(verifyStateEnvelope({ envelope: { ...env, revision: 3 }, stateAuthKey: TEST_KEY }).reason, 'AUTHENTICATED_STATE_INVALID');
});

// 4. Valid-length incorrect MAC rejected (S43-02)
runFixture(() => {
  assert.equal(verifyStateEnvelope({ envelope: { ...env, mac: 'a'.repeat(64) }, stateAuthKey: TEST_KEY }).reason, 'AUTHENTICATED_STATE_INVALID');
});

// 5. Wrong key, missing key, missing MAC, unsupported version, cross-project (S43-03)
runFixture(() => {
  assert.equal(verifyStateEnvelope({ envelope: env, stateAuthKey: 'wrong-key' }).reason, 'AUTHENTICATED_STATE_INVALID');
  assert.equal(verifyStateEnvelope({ envelope: env, stateAuthKey: '' }).reason, 'MISSING_STATE_AUTH_KEY');
  assert.equal(verifyStateEnvelope({ envelope: { ...env, mac: '' }, stateAuthKey: TEST_KEY }).reason, 'MALFORMED_OR_MISSING_MAC');
  assert.equal(verifyStateEnvelope({ envelope: { ...env, version: '2.0' }, stateAuthKey: TEST_KEY }).reason, 'UNSUPPORTED_ENVELOPE_VERSION');
  assert.equal(verifyStateEnvelope({ envelope: env, stateAuthKey: TEST_KEY, expectedProjectId: 'other-proj' }).reason, 'CROSS_PROJECT_SUBSTITUTION');
});

// 6. Negative revision & non-numeric sequence rejected
runFixture(() => {
  assert.throws(() => signStateEnvelope({ projectId: 'proj-1', revision: -1, sequence: 0, payload: {}, stateAuthKey: TEST_KEY }), /INVALID_REVISION/);
  assert.throws(() => signStateEnvelope({ projectId: 'proj-1', revision: 1, sequence: 'abc', payload: {}, stateAuthKey: TEST_KEY }), /INVALID_SEQUENCE/);
  assert.equal(verifyStateEnvelope({ envelope: { ...env, revision: -1 }, stateAuthKey: TEST_KEY }).reason, 'INVALID_REVISION');
  assert.equal(verifyStateEnvelope({ envelope: { ...env, sequence: 'abc' }, stateAuthKey: TEST_KEY }).reason, 'INVALID_SEQUENCE');
});

// 7. Unsupported JS payload values rejected (undefined, NaN, function, Date)
runFixture(() => {
  assert.throws(() => signStateEnvelope({ projectId: 'proj-1', revision: 1, sequence: 0, payload: { x: undefined }, stateAuthKey: TEST_KEY }), /UNSUPPORTED_VALUE_TYPE/);
  assert.throws(() => signStateEnvelope({ projectId: 'proj-1', revision: 1, sequence: 0, payload: { x: NaN }, stateAuthKey: TEST_KEY }), /UNSUPPORTED_NON_FINITE_NUMBER/);
  assert.throws(() => signStateEnvelope({ projectId: 'proj-1', revision: 1, sequence: 0, payload: { x: () => {} }, stateAuthKey: TEST_KEY }), /UNSUPPORTED_VALUE_TYPE/);
  assert.throws(() => signStateEnvelope({ projectId: 'proj-1', revision: 1, sequence: 0, payload: { x: new Date() }, stateAuthKey: TEST_KEY }), /UNSUPPORTED_NON_PLAIN_OBJECT/);
});

// 8. Undeclared envelope field rejected
runFixture(() => {
  assert.equal(verifyStateEnvelope({ envelope: { ...env, extra: 'rogue' }, stateAuthKey: TEST_KEY }).reason, 'UNDECLARED_ENVELOPE_FIELD');
});

console.log(JSON.stringify({ ok: true, milestone: '4.3-B', rfc4231Verified: true, fixturesPassed: executedCount }, null, 2));
