/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { signStateEnvelope, verifyStateEnvelope } from './authenticated-state.mjs';

const TEST_KEY = 'test-only-state-auth-key-not-for-production';

// 1. RFC 4231 Test Case 2 reference vector check
const rfcMac = crypto.createHmac('sha256', 'Jefe').update('what do ya want for nothing?').digest('hex');
assert.equal(rfcMac, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');

// 2. Valid envelope signs and verifies (S43-01)
const env = signStateEnvelope({ projectId: 'proj-1', revision: 2, sequence: 5, payload: { b: 2, a: 1 }, stateAuthKey: TEST_KEY });
const vOk = verifyStateEnvelope({ envelope: env, stateAuthKey: TEST_KEY, expectedProjectId: 'proj-1' });
assert.equal(vOk.ok, true);
assert.equal(vOk.revision, 2);

// 3. Payload tampering rejected (S43-02)
const tamperedPayload = { ...env, payload: { b: 999, a: 1 } };
assert.equal(verifyStateEnvelope({ envelope: tamperedPayload, stateAuthKey: TEST_KEY }).reason, 'AUTHENTICATED_STATE_INVALID');

// 4. Metadata tampering rejected (S43-02)
const tamperedMeta = { ...env, revision: 3 };
assert.equal(verifyStateEnvelope({ envelope: tamperedMeta, stateAuthKey: TEST_KEY }).reason, 'AUTHENTICATED_STATE_INVALID');

// 5. Wrong key, missing key, missing MAC, unsupported version, cross-project (S43-03)
assert.equal(verifyStateEnvelope({ envelope: env, stateAuthKey: 'wrong-key' }).reason, 'AUTHENTICATED_STATE_INVALID');
assert.equal(verifyStateEnvelope({ envelope: env, stateAuthKey: '' }).reason, 'MISSING_STATE_AUTH_KEY');
assert.equal(verifyStateEnvelope({ envelope: { ...env, mac: '' }, stateAuthKey: TEST_KEY }).reason, 'MALFORMED_OR_MISSING_MAC');
assert.equal(verifyStateEnvelope({ envelope: { ...env, version: '2.0' }, stateAuthKey: TEST_KEY }).reason, 'UNSUPPORTED_ENVELOPE_VERSION');
assert.equal(verifyStateEnvelope({ envelope: env, stateAuthKey: TEST_KEY, expectedProjectId: 'other-proj' }).reason, 'CROSS_PROJECT_SUBSTITUTION');

console.log(JSON.stringify({ ok: true, milestone: '4.3-B', rfc4231Verified: true, fixturesPassed: 8 }, null, 2));
