import path from 'node:path';

export const ACTION_TYPES = Object.freeze([
  'REQUIREMENT_INSPECTION',
  'PLANNING',
  'IMPLEMENTATION_WRITE',
  'COMMAND_EXECUTION',
  'ACCEPTANCE_TESTING',
  'REQUIREMENT_REVISION',
  'CONTRACT_RECOMPILATION',
  'FINAL_COMPLETION'
]);

const PROSPECTIVE_ALLOWED_PHASES = new Set(['AUTHORIZED', 'IN_PROGRESS', 'REVISED']);

export function registerManagedConversation({
  conversationId,
  sessionId,
  workspaceRoot,
  revision = 1,
  contractId,
  ttlMs = 3600_000,
  nowMs = Date.now()
}) {
  if (!conversationId || !sessionId || !workspaceRoot || !contractId) {
    throw new Error('MISSING_REQUIRED_BINDING_FIELDS');
  }
  return {
    conversationId,
    sessionId,
    workspaceRoot: path.resolve(workspaceRoot),
    revision,
    contractId,
    phase: 'AUTHORIZED',
    createdAtMs: nowMs,
    expiresAtMs: nowMs + ttlMs,
    revoked: false,
    acceptanceVerified: false
  };
}

export function validateManagedBinding(binding, {
  conversationId,
  workspaceRoot,
  revision,
  contractId,
  nowMs = Date.now()
} = {}) {
  if (!binding || typeof binding !== 'object') {
    return { ok: false, reason: 'MISSING_MANAGED_BINDING' };
  }
  if (binding.revoked) return { ok: false, reason: 'REVOKED_MANAGED_BINDING' };
  if (nowMs > binding.expiresAtMs) return { ok: false, reason: 'EXPIRED_MANAGED_BINDING' };
  if (conversationId !== binding.conversationId) return { ok: false, reason: 'CONVERSATION_MISMATCH' };
  if (workspaceRoot && path.resolve(workspaceRoot) !== path.resolve(binding.workspaceRoot)) {
    return { ok: false, reason: 'WORKSPACE_MISMATCH' };
  }
  if (revision !== undefined && revision !== binding.revision) {
    return { ok: false, reason: 'STALE_REVISION' };
  }
  if (contractId !== undefined && contractId !== binding.contractId) {
    return { ok: false, reason: 'CONTRACT_MISMATCH' };
  }
  return { ok: true, reason: 'BOUND' };
}

export function authorizeAction(binding, req) {
  if (!req || !ACTION_TYPES.includes(req.actionType)) {
    return { allowed: false, reason: 'UNKNOWN_ACTION_TYPE' };
  }
  const check = validateManagedBinding(binding, req);
  if (!check.ok) return { allowed: false, reason: check.reason };

  if (req.actionType === 'FINAL_COMPLETION') {
    if (!binding.acceptanceVerified) {
      return { allowed: false, reason: 'ACCEPTANCE_EVIDENCE_REQUIRED_FOR_COMPLETION' };
    }
    return { allowed: true, reason: 'AUTHORIZED_COMPLETION' };
  }

  if (!PROSPECTIVE_ALLOWED_PHASES.has(binding.phase)) {
    return { allowed: false, reason: 'INVALID_GOVERNANCE_PHASE' };
  }

  if (req.targetPath) {
    const resolvedTarget = path.resolve(req.targetPath);
    const resolvedRoot = path.resolve(binding.workspaceRoot);
    if (!resolvedTarget.startsWith(resolvedRoot)) {
      return { allowed: false, reason: 'OUTSIDE_WORKSPACE_BOUNDARY' };
    }
    if (resolvedTarget.includes('frozen-acceptance')) {
      return { allowed: false, reason: 'FROZEN_ACCEPTANCE_MODIFICATION_PROHIBITED' };
    }
  }

  if (req.command && /\b(rm\s+-rf|git\s+push|del\s+\/s)\b/i.test(req.command)) {
    return { allowed: false, reason: 'PROHIBITED_COMMAND' };
  }

  return { allowed: true, reason: 'AUTHORIZED_PROSPECTIVE_ACTION' };
}
