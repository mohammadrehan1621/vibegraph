/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { canonicalize } from './authenticated-state.mjs';
import {
  buildCanonicalReceiptBody,
  computeAuthorizationContextDigest,
  consumeChallengeAndAuthorize,
  createAuthorizationChallenge,
  evaluateAuthorizationValidity,
  RECEIPT_ALGORITHM,
  RECEIPT_DOMAIN,
  RECEIPT_VERSION,
  validateOperatorPublicKey,
  verifyAuthorizationReceipt,
} from './independent-authority.mjs';

// Fixture-only key pairs generated OUTSIDE the verification component.
// These do NOT represent actual human authorization.
const opKeys = crypto.generateKeyPairSync('ed25519');
const opPubPem = opKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const opPrivPem = opKeys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const otherKeys = crypto.generateKeyPairSync('ed25519');
const otherPubPem = otherKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const rsaKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const rsaPubPem = rsaKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();

const opFp = validateOperatorPublicKey(opPubPem).fingerprint;

function signFixtureReceipt({ challenge, receiptId = 'rcpt-1', privKey = opKeys.privateKey, keyFp = opFp, overrides = {}, ttlMs = 60000, nowMs = 1000 }) {
  const base = {
    version: RECEIPT_VERSION,
    domain: RECEIPT_DOMAIN,
    algorithm: RECEIPT_ALGORITHM,
    receiptId,
    operatorKeyFingerprint: keyFp,
    challengeNonce: challenge.challengeNonce,
    projectId: challenge.projectId,
    revision: challenge.revision,
    contractId: challenge.contractId,
    action: challenge.action,
    scope: challenge.scope,
    contextDigest: challenge.contextDigest,
    issuedAt: nowMs,
    expiresAt: nowMs + ttlMs,
    ...overrides,
  };
  const bodyBytes = Buffer.from(canonicalize(buildCanonicalReceiptBody(base)), 'utf8');
  const signature = crypto.sign(null, bodyBytes, privKey).toString('base64');
  return { ...base, signature };
}

const context = {
  projectId: 'proj-s45',
  revision: 2,
  contractId: 'contract-abc',
  action: 'AUTHORIZE_WORK',
  scope: 'STAGE_4_5_BOUNDED',
  policies: {
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
  },
};

const now = 1000;
const challenge = createAuthorizationChallenge({ ...context, ttlMs: 60000, nowMs: now });
const consumed = new Set();
const usedReceiptIds = new Set();
const revoked = new Set();
let fixturesPassed = 0;

// 1. Valid independently signed receipt + consumption
const validReceipt = signFixtureReceipt({ challenge, nowMs: now });
const r1 = consumeChallengeAndAuthorize({
  receipt: validReceipt,
  challenge,
  operatorPublicKeyPem: opPubPem,
  expectedContext: context,
  consumedNonces: consumed,
  usedReceiptIds,
  revokedReceiptIds: revoked,
  nowMs: now + 100,
});
assert.equal(r1.ok, true);
assert.equal(consumed.has(challenge.challengeNonce), true);
assert.equal(usedReceiptIds.has(validReceipt.receiptId), true);
assert.equal(evaluateAuthorizationValidity({ authRecord: r1.authorization, operatorPublicKeyPem: opPubPem, expectedContext: context, revokedReceiptIds: revoked, nowMs: now + 100 }).ok, true);
fixturesPassed++;

// 2. Replay of consumed challenge rejected
assert.equal(
  verifyAuthorizationReceipt({ receipt: validReceipt, challenge, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 200 }).reason,
  'CHALLENGE_ALREADY_CONSUMED'
);
fixturesPassed++;

// 3. Missing, malformed, and incorrect signature
const ch2 = createAuthorizationChallenge({ ...context, ttlMs: 60000, nowMs: now });
assert.equal(
  verifyAuthorizationReceipt({ receipt: { ...signFixtureReceipt({ challenge: ch2, nowMs: now }), signature: '' }, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'MISSING_SIGNATURE'
);
assert.equal(
  verifyAuthorizationReceipt({ receipt: { ...signFixtureReceipt({ challenge: ch2, nowMs: now }), signature: 'not-64-bytes' }, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'MALFORMED_SIGNATURE'
);
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, privKey: otherKeys.privateKey, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'INVALID_SIGNATURE'
);
fixturesPassed++;

// 4. Unsupported & substituted public keys
assert.equal(validateOperatorPublicKey(rsaPubPem).reason, 'UNSUPPORTED_PUBLIC_KEY_TYPE');
assert.equal(validateOperatorPublicKey('bad-pem').reason, 'INVALID_OPERATOR_PUBLIC_KEY');
const otherFp = validateOperatorPublicKey(otherPubPem).fingerprint;
const substituted = signFixtureReceipt({ challenge: ch2, privKey: otherKeys.privateKey, keyFp: otherFp, nowMs: now });
assert.equal(
  verifyAuthorizationReceipt({ receipt: substituted, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'PUBLIC_KEY_SUBSTITUTION_REJECTED'
);
fixturesPassed++;

// 5. Tampered signed field rejected
const tampered = { ...signFixtureReceipt({ challenge: ch2, nowMs: now }), scope: 'EXPANDED_SCOPE' };
assert.equal(
  verifyAuthorizationReceipt({ receipt: tampered, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'SCOPE_MISMATCH'
);
fixturesPassed++;

// 6. Cross-project, revision, contract, action mismatch
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: { ...context, projectId: 'other' }, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'CROSS_PROJECT_SUBSTITUTION'
);
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: { ...context, revision: 3 }, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'REVISION_MISMATCH'
);
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: { ...context, contractId: 'other-contract' }, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'CONTRACT_MISMATCH'
);
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: { ...context, action: 'OTHER_ACTION' }, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'ACTION_MISMATCH'
);
fixturesPassed++;

// 7. Authorization-context digest mismatch (policy change)
assert.equal(
  verifyAuthorizationReceipt({
    receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }),
    challenge: ch2,
    operatorPublicKeyPem: opPubPem,
    expectedContext: { ...context, policies: { ...context.policies, requireTrustedRecovery: false } },
    consumedNonces: consumed,
    nowMs: now + 10,
  }).reason,
  'CONTEXT_DIGEST_MISMATCH'
);
fixturesPassed++;

// 8. Unknown and expired challenges
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: null, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'UNKNOWN_CHALLENGE'
);
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 70000 }).reason,
  'CHALLENGE_EXPIRED'
);
fixturesPassed++;

// 9. Expired & revoked authorization validity
assert.equal(
  evaluateAuthorizationValidity({ authRecord: r1.authorization, operatorPublicKeyPem: opPubPem, expectedContext: context, revokedReceiptIds: revoked, nowMs: now + 70000 }).reason,
  'AUTHORIZATION_EXPIRED'
);
revoked.add(r1.authorization.receiptId);
assert.equal(
  evaluateAuthorizationValidity({ authRecord: r1.authorization, operatorPublicKeyPem: opPubPem, expectedContext: context, revokedReceiptIds: revoked, nowMs: now + 100 }).reason,
  'AUTHORIZATION_REVOKED'
);
fixturesPassed++;

// 10. Deterministic serialization & unsupported properties
const d1 = computeAuthorizationContextDigest(context);
const d2 = computeAuthorizationContextDigest({
  scope: context.scope,
  action: context.action,
  contractId: context.contractId,
  revision: context.revision,
  projectId: context.projectId,
  policies: {
    requireTrustedRecovery: true,
    requireAuthenticatedState: true,
    requireVerificationCoverage: true,
    requireSemanticCorrespondence: true,
  },
});
assert.equal(d1, d2);
const undeclared = { ...signFixtureReceipt({ challenge: ch2, nowMs: now }), extra: true };
assert.equal(
  verifyAuthorizationReceipt({ receipt: undeclared, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'UNDECLARED_RECEIPT_FIELD'
);
const withSym = { ...signFixtureReceipt({ challenge: ch2, nowMs: now }), [Symbol('x')]: 1 };
assert.equal(
  verifyAuthorizationReceipt({ receipt: withSym, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'UNSUPPORTED_SYMBOL_PROPERTY'
);
fixturesPassed++;

// 11. Failed consume leaves consumedNonces and usedReceiptIds unchanged
const sizeBefore = consumed.size;
const usedBefore = usedReceiptIds.size;
const badConsume = consumeChallengeAndAuthorize({
  receipt: tampered,
  challenge: ch2,
  operatorPublicKeyPem: opPubPem,
  expectedContext: context,
  consumedNonces: consumed,
  usedReceiptIds,
  nowMs: now + 10,
});
assert.equal(badConsume.ok, false);
assert.equal(consumed.size, sizeBefore);
assert.equal(usedReceiptIds.size, usedBefore);
fixturesPassed++;

// 12. B-IR-001: PKCS#8 private key PEM rejected by validateOperatorPublicKey
assert.equal(validateOperatorPublicKey(opPrivPem).reason, 'PRIVATE_KEY_REJECTED');
fixturesPassed++;

// 13. B-IR-002: Non-canonical Base64 signature with trailing garbage rejected
const nonCanonReceipt = signFixtureReceipt({ challenge: ch2, nowMs: now });
nonCanonReceipt.signature = `${nonCanonReceipt.signature}!!!`;
assert.equal(
  verifyAuthorizationReceipt({ receipt: nonCanonReceipt, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'MALFORMED_SIGNATURE'
);
fixturesPassed++;

// 14. B-IR-003: Invalid nowMs (NaN) rejected across verification and validity evaluation
assert.equal(
  verifyAuthorizationReceipt({ receipt: signFixtureReceipt({ challenge: ch2, nowMs: now }), challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: NaN }).reason,
  'INVALID_TIMESTAMP'
);
assert.equal(
  evaluateAuthorizationValidity({ authRecord: r1.authorization, operatorPublicKeyPem: opPubPem, expectedContext: context, nowMs: NaN }).reason,
  'INVALID_TIMESTAMP'
);
fixturesPassed++;

// 15. B-IR-004: Receipt claiming issuance before challenge rejected
const earlyReceipt = signFixtureReceipt({ challenge: ch2, nowMs: now - 500 });
assert.equal(
  verifyAuthorizationReceipt({ receipt: earlyReceipt, challenge: ch2, operatorPublicKeyPem: opPubPem, expectedContext: context, consumedNonces: consumed, nowMs: now + 10 }).reason,
  'RECEIPT_CHRONOLOGY_INVALID'
);
fixturesPassed++;

// 16. B-IR-005: Fabricated authorization record without signed receipt rejected
const fabricatedAuth = { ...context, receiptId: 'fake', mode: 'INDEPENDENT_KEY_SIGNED', valid: true, expiresAt: now + 60000 };
assert.equal(
  evaluateAuthorizationValidity({ authRecord: fabricatedAuth, operatorPublicKeyPem: opPubPem, expectedContext: context, nowMs: now + 10 }).reason,
  'MISSING_CRYPTOGRAPHIC_PROVENANCE'
);
fixturesPassed++;

// 17. B-IR-006: Duplicate receiptId across distinct challenges rejected without mutating state
const dupIdReceipt = signFixtureReceipt({ challenge: ch2, receiptId: 'rcpt-1', nowMs: now });
const usedBeforeDup = usedReceiptIds.size;
const dupRes = consumeChallengeAndAuthorize({
  receipt: dupIdReceipt,
  challenge: ch2,
  operatorPublicKeyPem: opPubPem,
  expectedContext: context,
  consumedNonces: consumed,
  usedReceiptIds,
  nowMs: now + 10,
});
assert.equal(dupRes.reason, 'DUPLICATE_RECEIPT_ID');
assert.equal(usedReceiptIds.size, usedBeforeDup);
assert.equal(consumed.has(ch2.challengeNonce), false);
fixturesPassed++;

// 18. B-IR-007: Safe expiration arithmetic overflow rejected
assert.throws(() => createAuthorizationChallenge({ ...context, ttlMs: 10, nowMs: Number.MAX_SAFE_INTEGER }), /TIMESTAMP_OVERFLOW/);
fixturesPassed++;

console.log(JSON.stringify({ ok: true, milestone: '4.5-B-corrective', algorithm: 'Ed25519', fixturesPassed }, null, 2));
