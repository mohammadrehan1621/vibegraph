import crypto from 'node:crypto';

export function checkIntentTransition({
  originalIntent,
  proposedIntent,
  originalDomain,
  proposedDomain,
  operatorAuthorized = false
}) {
  const domainChanged = originalDomain !== proposedDomain;
  const intentChanged = originalIntent !== proposedIntent;
  if ((domainChanged || intentChanged) && !operatorAuthorized) {
    return {
      allowed: false,
      reason: domainChanged ? 'UNAUTHORIZED_DOMAIN_SUBSTITUTION' : 'UNAUTHORIZED_INTENT_MODIFICATION',
      originalDomain,
      proposedDomain
    };
  }
  return {
    allowed: true,
    reason: domainChanged || intentChanged ? 'OPERATOR_AUTHORIZED_REVISION' : 'UNCHANGED',
    originalDomain,
    proposedDomain
  };
}

export function createOperatorConfirmation({
  mode = 'OPERATOR_ATTESTED',
  operatorId,
  sessionId,
  requirementId,
  revision,
  scope,
  evidenceDigest,
  contractId,
  nonce = crypto.randomUUID(),
  ttlMs = 300_000,
  nowMs = Date.now(),
  operatorSecret
}) {
  if (!operatorSecret) throw new Error('OPERATOR_SECRET_REQUIRED');
  if (!operatorId || !sessionId || !requirementId || revision === undefined || !scope || !evidenceDigest || !contractId) {
    throw new Error('MISSING_CONFIRMATION_FIELDS');
  }
  const expiresAtMs = nowMs + ttlMs;
  const payload = JSON.stringify({ mode, operatorId, sessionId, requirementId, revision, scope, evidenceDigest, contractId, nonce, expiresAtMs });
  const hmac = crypto.createHmac('sha256', operatorSecret).update(payload).digest('hex');
  return { mode, operatorId, sessionId, requirementId, revision, scope, evidenceDigest, contractId, nonce, expiresAtMs, hmac };
}

export function verifyOperatorConfirmation(conf, expected, { operatorSecret, seenNonces = new Set(), nowMs = Date.now() } = {}) {
  if (!conf || typeof conf !== 'object') return { ok: false, reason: 'MISSING_CONFIRMATION' };
  if (conf.mode === 'SCRIPTED_DEMO' && !expected.allowScriptedDemo) {
    return { ok: false, reason: 'SCRIPTED_DEMO_REJECTED_FOR_MANAGED_SESSION' };
  }
  if (!operatorSecret) return { ok: false, reason: 'OPERATOR_SECRET_REQUIRED' };
  if (typeof conf.expiresAtMs !== 'number' || nowMs > conf.expiresAtMs) return { ok: false, reason: 'EXPIRED_CONFIRMATION' };
  if (!conf.nonce || seenNonces.has(conf.nonce)) return { ok: false, reason: 'REPLAYED_OR_MISSING_NONCE' };

  const payload = JSON.stringify({
    mode: conf.mode,
    operatorId: conf.operatorId,
    sessionId: conf.sessionId,
    requirementId: conf.requirementId,
    revision: conf.revision,
    scope: conf.scope,
    evidenceDigest: conf.evidenceDigest,
    contractId: conf.contractId,
    nonce: conf.nonce,
    expiresAtMs: conf.expiresAtMs
  });
  const expectedHmac = crypto.createHmac('sha256', operatorSecret).update(payload).digest('hex');
  if (conf.hmac !== expectedHmac) return { ok: false, reason: 'INVALID_OPERATOR_HMAC' };

  if (
    conf.sessionId !== expected.sessionId ||
    conf.requirementId !== expected.requirementId ||
    conf.revision !== expected.revision ||
    conf.scope !== expected.scope ||
    conf.evidenceDigest !== expected.evidenceDigest ||
    conf.contractId !== expected.contractId
  ) {
    return { ok: false, reason: 'CONFIRMATION_BINDING_MISMATCH' };
  }

  seenNonces.add(conf.nonce);
  return { ok: true, reason: 'VERIFIED_OPERATOR_CONFIRMATION' };
}
