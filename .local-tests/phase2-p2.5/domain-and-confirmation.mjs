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
  requirementId,
  revision,
  scope,
  evidenceDigest,
  contractId,
  timestamp = new Date().toISOString()
}) {
  if (!operatorId || !requirementId || revision === undefined || !scope || !contractId) {
    throw new Error('MISSING_CONFIRMATION_FIELDS');
  }
  const payload = JSON.stringify({ mode, operatorId, requirementId, revision, scope, evidenceDigest, contractId, timestamp });
  const digest = crypto.createHash('sha256').update(payload).digest('hex');
  return { mode, operatorId, requirementId, revision, scope, evidenceDigest, contractId, timestamp, digest };
}

export function verifyOperatorConfirmation(conf, expected) {
  if (!conf || typeof conf !== 'object') return { ok: false, reason: 'MISSING_CONFIRMATION' };
  if (conf.mode === 'SCRIPTED_DEMO' && !expected.allowScriptedDemo) {
    return { ok: false, reason: 'SCRIPTED_DEMO_REJECTED_FOR_MANAGED_SESSION' };
  }
  if (conf.operatorId === 'agent' || conf.operatorId === 'self') {
    return { ok: false, reason: 'AGENT_SELF_CONFIRMATION_PROHIBITED' };
  }
  const recomputed = crypto.createHash('sha256').update(JSON.stringify({
    mode: conf.mode,
    operatorId: conf.operatorId,
    requirementId: conf.requirementId,
    revision: conf.revision,
    scope: conf.scope,
    evidenceDigest: conf.evidenceDigest,
    contractId: conf.contractId,
    timestamp: conf.timestamp
  })).digest('hex');
  if (recomputed !== conf.digest) return { ok: false, reason: 'CONFIRMATION_DIGEST_MISMATCH' };
  if (conf.requirementId !== expected.requirementId || conf.revision !== expected.revision || conf.contractId !== expected.contractId) {
    return { ok: false, reason: 'CONFIRMATION_BINDING_MISMATCH' };
  }
  return { ok: true, reason: 'VERIFIED_OPERATOR_CONFIRMATION' };
}
