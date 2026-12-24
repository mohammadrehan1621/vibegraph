/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import crypto from 'node:crypto';
import { assertSupportedJsonValue, canonicalize } from './authenticated-state.mjs';

export const RECEIPT_VERSION = '1.0';
export const RECEIPT_DOMAIN = 'vibegraph-independent-auth-v1';
export const RECEIPT_ALGORITHM = 'Ed25519';

const SPKI_PEM_REGEX = /^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PUBLIC KEY-----$/;
const CANONICAL_ED25519_SIG_B64_REGEX = /^[A-Za-z0-9+/]{86}==$/;

const ALLOWED_RECEIPT_KEYS = new Set([
  'version',
  'domain',
  'algorithm',
  'receiptId',
  'operatorKeyFingerprint',
  'challengeNonce',
  'projectId',
  'revision',
  'contractId',
  'action',
  'scope',
  'contextDigest',
  'issuedAt',
  'expiresAt',
  'signature',
]);

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isSafeTimestamp(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

export function validateOperatorPublicKey(publicKeyPem) {
  if (!isNonEmptyString(publicKeyPem)) {
    return { ok: false, reason: 'MISSING_OPERATOR_PUBLIC_KEY' };
  }
  const trimmed = publicKeyPem.trim();
  if (/PRIVATE\s+KEY/i.test(trimmed)) {
    return { ok: false, reason: 'PRIVATE_KEY_REJECTED' };
  }
  if (!SPKI_PEM_REGEX.test(trimmed)) {
    return { ok: false, reason: 'INVALID_OPERATOR_PUBLIC_KEY' };
  }
  try {
    const keyObj = crypto.createPublicKey({ key: trimmed, format: 'pem', type: 'spki' });
    if (keyObj.type !== 'public' || keyObj.asymmetricKeyType !== 'ed25519') {
      return { ok: false, reason: 'UNSUPPORTED_PUBLIC_KEY_TYPE' };
    }
    const der = keyObj.export({ type: 'spki', format: 'der' });
    const fingerprint = crypto.createHash('sha256').update(der).digest('hex');
    return { ok: true, keyObj, fingerprint };
  } catch {
    return { ok: false, reason: 'INVALID_OPERATOR_PUBLIC_KEY' };
  }
}

export function computeAuthorizationContextDigest(context) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    throw new Error('INVALID_AUTHORIZATION_CONTEXT');
  }
  const { projectId, revision, contractId, action, scope, policies = {} } = context;
  if (!isNonEmptyString(projectId)) throw new Error('INVALID_PROJECT_ID');
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('INVALID_REVISION');
  if (!isNonEmptyString(contractId)) throw new Error('INVALID_CONTRACT_ID');
  if (!isNonEmptyString(action)) throw new Error('INVALID_ACTION');
  if (!isNonEmptyString(scope)) throw new Error('INVALID_SCOPE');
  assertSupportedJsonValue(policies);
  const body = {
    version: RECEIPT_VERSION,
    domain: RECEIPT_DOMAIN,
    projectId,
    revision,
    contractId,
    action,
    scope,
    policies,
  };
  return crypto.createHash('sha256').update(canonicalize(body)).digest('hex');
}

export function createAuthorizationChallenge({
  projectId,
  revision,
  contractId,
  action,
  scope,
  policies = {},
  ttlMs = 300000,
  nowMs = Date.now(),
}) {
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) throw new Error('INVALID_CHALLENGE_TTL');
  if (!isSafeTimestamp(nowMs)) throw new Error('INVALID_TIMESTAMP');
  if (nowMs > Number.MAX_SAFE_INTEGER - ttlMs || !isSafeTimestamp(nowMs + ttlMs)) {
    throw new Error('TIMESTAMP_OVERFLOW');
  }
  const contextDigest = computeAuthorizationContextDigest({
    projectId,
    revision,
    contractId,
    action,
    scope,
    policies,
  });
  return {
    version: RECEIPT_VERSION,
    domain: RECEIPT_DOMAIN,
    challengeNonce: crypto.randomBytes(32).toString('hex'),
    projectId,
    revision,
    contractId,
    action,
    scope,
    contextDigest,
    issuedAt: nowMs,
    expiresAt: nowMs + ttlMs,
  };
}

export function buildCanonicalReceiptBody(receipt) {
  return {
    version: receipt.version,
    domain: receipt.domain,
    algorithm: receipt.algorithm,
    receiptId: receipt.receiptId,
    operatorKeyFingerprint: receipt.operatorKeyFingerprint,
    challengeNonce: receipt.challengeNonce,
    projectId: receipt.projectId,
    revision: receipt.revision,
    contractId: receipt.contractId,
    action: receipt.action,
    scope: receipt.scope,
    contextDigest: receipt.contextDigest,
    issuedAt: receipt.issuedAt,
    expiresAt: receipt.expiresAt,
  };
}

function validateReceiptSchema(receipt) {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) {
    return { ok: false, reason: 'MALFORMED_RECEIPT' };
  }
  if (Object.getOwnPropertySymbols(receipt).length > 0) {
    return { ok: false, reason: 'UNSUPPORTED_SYMBOL_PROPERTY' };
  }
  const ownNames = Object.getOwnPropertyNames(receipt);
  const enumKeys = Object.keys(receipt);
  if (ownNames.length !== enumKeys.length) {
    return { ok: false, reason: 'UNSUPPORTED_NON_ENUMERABLE_PROPERTY' };
  }
  for (const k of ownNames) {
    if (!ALLOWED_RECEIPT_KEYS.has(k)) {
      return { ok: false, reason: 'UNDECLARED_RECEIPT_FIELD', field: k };
    }
    const desc = Object.getOwnPropertyDescriptor(receipt, k);
    if (desc && ('get' in desc || 'set' in desc)) {
      return { ok: false, reason: 'UNSUPPORTED_ACCESSOR_PROPERTY' };
    }
  }
  try {
    assertSupportedJsonValue(receipt);
  } catch (err) {
    return { ok: false, reason: err.message };
  }
  if (
    receipt.version !== RECEIPT_VERSION ||
    receipt.domain !== RECEIPT_DOMAIN ||
    receipt.algorithm !== RECEIPT_ALGORITHM
  ) {
    return { ok: false, reason: 'UNSUPPORTED_RECEIPT_VERSION_OR_DOMAIN' };
  }
  if (
    !isNonEmptyString(receipt.receiptId) ||
    !isNonEmptyString(receipt.projectId) ||
    !Number.isSafeInteger(receipt.revision) || receipt.revision < 0 ||
    !isNonEmptyString(receipt.contractId) ||
    !isNonEmptyString(receipt.action) ||
    !isNonEmptyString(receipt.scope) ||
    typeof receipt.operatorKeyFingerprint !== 'string' || !/^[0-9a-f]{64}$/i.test(receipt.operatorKeyFingerprint) ||
    typeof receipt.challengeNonce !== 'string' || !/^[0-9a-f]{64}$/i.test(receipt.challengeNonce) ||
    typeof receipt.contextDigest !== 'string' || !/^[0-9a-f]{64}$/i.test(receipt.contextDigest) ||
    !isSafeTimestamp(receipt.issuedAt) ||
    !isSafeTimestamp(receipt.expiresAt) || receipt.expiresAt <= receipt.issuedAt
  ) {
    return { ok: false, reason: 'INVALID_RECEIPT_METADATA' };
  }
  if (typeof receipt.signature !== 'string' || receipt.signature.trim().length === 0) {
    return { ok: false, reason: 'MISSING_SIGNATURE' };
  }
  return { ok: true };
}

function validateChallengeMetadata(challenge) {
  if (!challenge || typeof challenge !== 'object' || Array.isArray(challenge)) {
    return { ok: false, reason: 'UNKNOWN_CHALLENGE' };
  }
  if (
    challenge.version !== RECEIPT_VERSION ||
    challenge.domain !== RECEIPT_DOMAIN ||
    typeof challenge.challengeNonce !== 'string' || !/^[0-9a-f]{64}$/i.test(challenge.challengeNonce) ||
    typeof challenge.contextDigest !== 'string' || !/^[0-9a-f]{64}$/i.test(challenge.contextDigest) ||
    !isSafeTimestamp(challenge.issuedAt) ||
    !isSafeTimestamp(challenge.expiresAt) ||
    challenge.expiresAt <= challenge.issuedAt
  ) {
    return { ok: false, reason: 'INVALID_CHALLENGE_METADATA' };
  }
  return { ok: true };
}

export function verifyAuthorizationReceipt({
  receipt,
  challenge,
  operatorPublicKeyPem,
  expectedContext,
  consumedNonces = new Set(),
  usedReceiptIds = new Set(),
  revokedReceiptIds = new Set(),
  nowMs = Date.now(),
  checkChallengeConsumption = true,
  checkChallengeExpiry = true,
  checkReceiptIdUniqueness = true,
}) {
  if (!isSafeTimestamp(nowMs)) {
    return { ok: false, reason: 'INVALID_TIMESTAMP' };
  }
  const keyCheck = validateOperatorPublicKey(operatorPublicKeyPem);
  if (!keyCheck.ok) return keyCheck;

  const schemaCheck = validateReceiptSchema(receipt);
  if (!schemaCheck.ok) return schemaCheck;

  const challengeCheck = validateChallengeMetadata(challenge);
  if (!challengeCheck.ok) return challengeCheck;

  if (receipt.operatorKeyFingerprint !== keyCheck.fingerprint) {
    return { ok: false, reason: 'PUBLIC_KEY_SUBSTITUTION_REJECTED' };
  }
  if (receipt.challengeNonce !== challenge.challengeNonce) {
    return { ok: false, reason: 'CHALLENGE_NONCE_MISMATCH' };
  }
  if (checkChallengeConsumption && consumedNonces.has(receipt.challengeNonce)) {
    return { ok: false, reason: 'CHALLENGE_ALREADY_CONSUMED' };
  }
  if (checkReceiptIdUniqueness && usedReceiptIds.has(receipt.receiptId)) {
    return { ok: false, reason: 'DUPLICATE_RECEIPT_ID' };
  }
  if (receipt.issuedAt < challenge.issuedAt || receipt.issuedAt >= challenge.expiresAt) {
    return { ok: false, reason: 'RECEIPT_CHRONOLOGY_INVALID' };
  }
  if (checkChallengeExpiry && nowMs >= challenge.expiresAt) {
    return { ok: false, reason: 'CHALLENGE_EXPIRED' };
  }
  if (revokedReceiptIds.has(receipt.receiptId)) {
    return { ok: false, reason: 'AUTHORIZATION_REVOKED' };
  }
  if (nowMs < receipt.issuedAt || nowMs >= receipt.expiresAt) {
    return { ok: false, reason: 'AUTHORIZATION_EXPIRED' };
  }

  let expectedDigest;
  try {
    expectedDigest = computeAuthorizationContextDigest(expectedContext);
  } catch (err) {
    return { ok: false, reason: err.message };
  }
  if (receipt.projectId !== expectedContext.projectId) {
    return { ok: false, reason: 'CROSS_PROJECT_SUBSTITUTION' };
  }
  if (receipt.revision !== expectedContext.revision) {
    return { ok: false, reason: 'REVISION_MISMATCH' };
  }
  if (receipt.contractId !== expectedContext.contractId) {
    return { ok: false, reason: 'CONTRACT_MISMATCH' };
  }
  if (receipt.action !== expectedContext.action) {
    return { ok: false, reason: 'ACTION_MISMATCH' };
  }
  if (receipt.scope !== expectedContext.scope) {
    return { ok: false, reason: 'SCOPE_MISMATCH' };
  }
  if (receipt.contextDigest !== expectedDigest || challenge.contextDigest !== expectedDigest) {
    return { ok: false, reason: 'CONTEXT_DIGEST_MISMATCH' };
  }

  if (!CANONICAL_ED25519_SIG_B64_REGEX.test(receipt.signature)) {
    return { ok: false, reason: 'MALFORMED_SIGNATURE' };
  }
  const sigBytes = Buffer.from(receipt.signature, 'base64');
  if (sigBytes.length !== 64 || sigBytes.toString('base64') !== receipt.signature) {
    return { ok: false, reason: 'MALFORMED_SIGNATURE' };
  }

  const bodyBytes = Buffer.from(canonicalize(buildCanonicalReceiptBody(receipt)), 'utf8');
  let verified = false;
  try {
    verified = crypto.verify(null, bodyBytes, keyCheck.keyObj, sigBytes);
  } catch {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }
  if (!verified) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }

  return {
    ok: true,
    receiptId: receipt.receiptId,
    operatorKeyFingerprint: keyCheck.fingerprint,
    contextDigest: expectedDigest,
    challengeNonce: receipt.challengeNonce,
    expiresAt: receipt.expiresAt,
  };
}

export function consumeChallengeAndAuthorize({
  receipt,
  challenge,
  operatorPublicKeyPem,
  expectedContext,
  consumedNonces,
  usedReceiptIds = new Set(),
  revokedReceiptIds = new Set(),
  nowMs = Date.now(),
}) {
  const res = verifyAuthorizationReceipt({
    receipt,
    challenge,
    operatorPublicKeyPem,
    expectedContext,
    consumedNonces,
    usedReceiptIds,
    revokedReceiptIds,
    nowMs,
  });
  if (!res.ok) return res;
  consumedNonces.add(receipt.challengeNonce);
  usedReceiptIds.add(receipt.receiptId);
  return {
    ok: true,
    authorization: {
      receiptId: receipt.receiptId,
      operatorKeyFingerprint: res.operatorKeyFingerprint,
      projectId: receipt.projectId,
      revision: receipt.revision,
      contractId: receipt.contractId,
      action: receipt.action,
      scope: receipt.scope,
      contextDigest: receipt.contextDigest,
      challengeNonce: receipt.challengeNonce,
      issuedAt: receipt.issuedAt,
      expiresAt: receipt.expiresAt,
      mode: 'INDEPENDENT_KEY_SIGNED',
      valid: true,
      receipt: JSON.parse(JSON.stringify(receipt)),
      challenge: JSON.parse(JSON.stringify(challenge)),
    },
  };
}

export function evaluateAuthorizationValidity({
  authRecord,
  operatorPublicKeyPem,
  expectedContext,
  revokedReceiptIds = new Set(),
  nowMs = Date.now(),
}) {
  if (!isSafeTimestamp(nowMs)) {
    return { ok: false, reason: 'INVALID_TIMESTAMP' };
  }
  if (!authRecord || typeof authRecord !== 'object' || authRecord.valid !== true) {
    return { ok: false, reason: 'AUTHORIZATION_INVALID' };
  }
  if (authRecord.mode !== 'INDEPENDENT_KEY_SIGNED') {
    return { ok: false, reason: 'INDEPENDENT_AUTHORITY_REQUIRED' };
  }
  if (!authRecord.receipt || !authRecord.challenge) {
    return { ok: false, reason: 'MISSING_CRYPTOGRAPHIC_PROVENANCE' };
  }
  const recheck = verifyAuthorizationReceipt({
    receipt: authRecord.receipt,
    challenge: authRecord.challenge,
    operatorPublicKeyPem,
    expectedContext,
    revokedReceiptIds,
    nowMs,
    checkChallengeConsumption: false,
    checkChallengeExpiry: false,
    checkReceiptIdUniqueness: false,
  });
  if (!recheck.ok) return recheck;
  if (
    authRecord.receiptId !== authRecord.receipt.receiptId ||
    authRecord.challengeNonce !== authRecord.receipt.challengeNonce ||
    authRecord.contextDigest !== authRecord.receipt.contextDigest
  ) {
    return { ok: false, reason: 'AUTHORIZATION_PROVENANCE_MISMATCH' };
  }
  return { ok: true, reason: 'INDEPENDENT_AUTHORIZATION_VALID' };
}
