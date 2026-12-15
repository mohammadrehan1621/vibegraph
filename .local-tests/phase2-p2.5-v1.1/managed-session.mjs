import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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

const VALID_PHASES = new Set(['AUTHORIZED', 'IN_PROGRESS', 'REVISED', 'COMPLETED']);
const PROSPECTIVE_ALLOWED_PHASES = new Set(['AUTHORIZED', 'IN_PROGRESS', 'REVISED']);

function canonicalizeForContainment(targetPath) {
  const resolved = path.resolve(targetPath);
  if (fs.existsSync(resolved)) {
    return fs.realpathSync(resolved);
  }
  const parts = [];
  let curr = resolved;
  while (!fs.existsSync(curr)) {
    const parent = path.dirname(curr);
    if (parent === curr) break;
    parts.unshift(path.basename(curr));
    curr = parent;
  }
  const base = fs.existsSync(curr) ? fs.realpathSync(curr) : curr;
  return path.join(base, ...parts);
}

export function isPathInsideRoot(targetPath, rootPath) {
  if (typeof targetPath !== 'string' || !targetPath.trim() || typeof rootPath !== 'string' || !rootPath.trim()) {
    return false;
  }
  const normRoot = canonicalizeForContainment(rootPath);
  const normTarget = canonicalizeForContainment(targetPath);
  const a = process.platform === 'win32' ? normRoot.toLowerCase() : normRoot;
  const b = process.platform === 'win32' ? normTarget.toLowerCase() : normTarget;
  const rel = path.relative(a, b);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function registerManagedConversation({
  conversationId,
  sessionId,
  workspaceRoot,
  revision = 1,
  contractId,
  ttlMs = 3600_000,
  nowMs = Date.now(),
  stateSecret = 'vibegraph-p25-state-secret'
}) {
  if (!conversationId || !sessionId || !workspaceRoot || !contractId || !Number.isInteger(revision) || revision < 1 || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new Error('MISSING_OR_INVALID_BINDING_FIELDS');
  }
  const record = {
    conversationId,
    sessionId,
    workspaceRoot: canonicalizeForContainment(workspaceRoot),
    revision,
    contractId,
    phase: 'AUTHORIZED',
    createdAtMs: nowMs,
    expiresAtMs: nowMs + ttlMs,
    revoked: false
  };
  record.stateHmac = computeStateHmac(record, stateSecret);
  return record;
}

export function computeStateHmac(record, stateSecret) {
  const { stateHmac: _ignored, ...rest } = record;
  return crypto.createHmac('sha256', stateSecret).update(JSON.stringify(rest)).digest('hex');
}

export function validatePersistentBindingSchema(binding, stateSecret = 'vibegraph-p25-state-secret') {
  if (!binding || typeof binding !== 'object') return { ok: false, reason: 'CORRUPTED_OR_MISSING_BINDING' };
  if (typeof binding.conversationId !== 'string' || !binding.conversationId) return { ok: false, reason: 'MISSING_CONVERSATION_ID' };
  if (typeof binding.sessionId !== 'string' || !binding.sessionId) return { ok: false, reason: 'MISSING_SESSION_ID' };
  if (typeof binding.workspaceRoot !== 'string' || !binding.workspaceRoot) return { ok: false, reason: 'MISSING_WORKSPACE_ROOT' };
  if (!Number.isInteger(binding.revision) || binding.revision < 1) return { ok: false, reason: 'INVALID_REVISION' };
  if (typeof binding.contractId !== 'string' || !binding.contractId) return { ok: false, reason: 'MISSING_CONTRACT_ID' };
  if (!VALID_PHASES.has(binding.phase)) return { ok: false, reason: 'INVALID_PHASE' };
  if (!Number.isFinite(binding.createdAtMs) || !Number.isFinite(binding.expiresAtMs)) return { ok: false, reason: 'MISSING_OR_INVALID_EXPIRY' };
  if (typeof binding.revoked !== 'boolean') return { ok: false, reason: 'INVALID_REVOKED_FLAG' };
  if (typeof binding.stateHmac !== 'string' || binding.stateHmac !== computeStateHmac(binding, stateSecret)) {
    return { ok: false, reason: 'STATE_INTEGRITY_HMAC_MISMATCH' };
  }
  return { ok: true };
}

export function validateManagedBinding(binding, req, stateSecret = 'vibegraph-p25-state-secret') {
  const schema = validatePersistentBindingSchema(binding, stateSecret);
  if (!schema.ok) return schema;
  if (!req || typeof req !== 'object') return { ok: false, reason: 'MISSING_REQUEST' };

  const nowMs = req.nowMs ?? Date.now();
  if (!Number.isFinite(nowMs)) return { ok: false, reason: 'INVALID_TIMESTAMP' };
  if (binding.revoked) return { ok: false, reason: 'REVOKED_MANAGED_BINDING' };
  if (nowMs > binding.expiresAtMs) return { ok: false, reason: 'EXPIRED_MANAGED_BINDING' };

  if (!req.conversationId || req.conversationId !== binding.conversationId) return { ok: false, reason: 'CONVERSATION_MISMATCH' };
  if (!req.sessionId || req.sessionId !== binding.sessionId) return { ok: false, reason: 'SESSION_MISMATCH' };
  if (!req.workspaceRoot || canonicalizeForContainment(req.workspaceRoot).toLowerCase() !== binding.workspaceRoot.toLowerCase()) {
    return { ok: false, reason: 'WORKSPACE_MISMATCH' };
  }
  if (!Number.isInteger(req.revision) || req.revision !== binding.revision) return { ok: false, reason: 'STALE_REVISION' };
  if (!req.contractId || req.contractId !== binding.contractId) return { ok: false, reason: 'CONTRACT_MISMATCH' };

  return { ok: true, reason: 'BOUND' };
}

export function authorizeAction(binding, req, stateSecret = 'vibegraph-p25-state-secret') {
  if (!req || !ACTION_TYPES.includes(req.actionType)) {
    return { allowed: false, reason: 'UNKNOWN_ACTION_TYPE' };
  }
  const check = validateManagedBinding(binding, req, stateSecret);
  if (!check.ok) return { allowed: false, reason: check.reason };

  if (req.actionType === 'FINAL_COMPLETION') {
    const ev = req.acceptanceEvidence;
    if (!ev || ev.passed !== true || ev.sessionId !== binding.sessionId || ev.revision !== binding.revision || ev.contractId !== binding.contractId || !ev.frozenSuiteHash) {
      return { allowed: false, reason: 'UNVERIFIED_OR_MISMATCHED_ACCEPTANCE_EVIDENCE' };
    }
    return { allowed: true, reason: 'AUTHORIZED_COMPLETION' };
  }

  if (!PROSPECTIVE_ALLOWED_PHASES.has(binding.phase)) {
    return { allowed: false, reason: 'INVALID_GOVERNANCE_PHASE' };
  }

  if (req.actionType === 'IMPLEMENTATION_WRITE') {
    if (typeof req.targetPath !== 'string' || !req.targetPath.trim()) {
      return { allowed: false, reason: 'MISSING_TARGET_PATH' };
    }
    if (!isPathInsideRoot(req.targetPath, binding.workspaceRoot)) {
      return { allowed: false, reason: 'OUTSIDE_WORKSPACE_BOUNDARY' };
    }
    if (req.targetPath.toLowerCase().includes('frozen-acceptance')) {
      return { allowed: false, reason: 'FROZEN_ACCEPTANCE_MODIFICATION_PROHIBITED' };
    }
  }

  return { allowed: true, reason: 'AUTHORIZED_PROSPECTIVE_ACTION' };
}
