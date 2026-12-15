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
  nonce = crypto.randomBytes(16).toString('hex'),
  timestampMs = Date.now(),
  ttlMs = 300_000,
  operatorSecret
}) {
  if (!operatorSecret || !operatorId || !sessionId || !requirementId || !Number.isInteger(revision) || !scope || !evidenceDigest || !contractId) {
    throw new Error('MISSING_CONFIRMATION_FIELDS');
  }
  const expiresAtMs = timestampMs + ttlMs;
  const payload = JSON.stringify({ mode, operatorId, sessionId, requirementId, revision, scope, evidenceDigest, contractId, nonce, timestampMs, expiresAtMs });
  const hmac = crypto.createHmac('sha256', operatorSecret).update(payload).digest('hex');
  return { mode, operatorId, sessionId, requirementId, revision, scope, evidenceDigest, contractId, nonce, timestampMs, expiresAtMs, hmac };
}

export function verifyOperatorConfirmation(conf, expected, { operatorSecret, usedNonces = new Set(), nowMs = Date.now() } = {}) {
  if (!conf || typeof conf !== 'object') return { ok: false, reason: 'MISSING_CONFIRMATION' };
  if (conf.mode === 'SCRIPTED_DEMO' && !expected.allowScriptedDemo) {
    return { ok: false, reason: 'SCRIPTED_DEMO_REJECTED_FOR_MANAGED_SESSION' };
  }
  if (conf.operatorId === 'agent' || conf.operatorId === 'self') {
    return { ok: false, reason: 'AGENT_SELF_CONFIRMATION_PROHIBITED' };
  }
  if (!operatorSecret) return { ok: false, reason: 'MISSING_OPERATOR_SECRET' };
  if (!Number.isFinite(conf.expiresAtMs) || nowMs > conf.expiresAtMs) {
    return { ok: false, reason: 'EXPIRED_CONFIRMATION' };
  }
  if (!conf.nonce || usedNonces.has(conf.nonce)) {
    return { ok: false, reason: 'REPLAYED_OR_MISSING_NONCE' };
  }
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
    timestampMs: conf.timestampMs,
    expiresAtMs: conf.expiresAtMs
  });
  const expectedHmac = crypto.createHmac('sha256', operatorSecret).update(payload).digest('hex');
  if (conf.hmac !== expectedHmac) return { ok: false, reason: 'OPERATOR_HMAC_VERIFICATION_FAILED' };

  if (
    conf.operatorId !== expected.operatorId ||
    conf.sessionId !== expected.sessionId ||
    conf.requirementId !== expected.requirementId ||
    conf.revision !== expected.revision ||
    conf.scope !== expected.scope ||
    conf.evidenceDigest !== expected.evidenceDigest ||
    conf.contractId !== expected.contractId
  ) {
    return { ok: false, reason: 'CONFIRMATION_BINDING_MISMATCH' };
  }
  usedNonces.add(conf.nonce);
  return { ok: true, reason: 'VERIFIED_OPERATOR_CONFIRMATION' };
}
