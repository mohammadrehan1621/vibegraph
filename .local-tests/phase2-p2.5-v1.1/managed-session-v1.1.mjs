import fs from 'node:fs';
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
const ALLOWED_EXECUTABLES = new Set(['node']);

function canonicalizeTarget(targetPath) {
  const resolved = path.resolve(targetPath);
  if (fs.existsSync(resolved)) return fs.realpathSync(resolved);
  const parent = path.dirname(resolved);
  if (fs.existsSync(parent)) return path.join(fs.realpathSync(parent), path.basename(resolved));
  return resolved;
}

export function isPathInsideRoot(targetPath, workspaceRoot) {
  if (!targetPath || !workspaceRoot) return false;
  const rootCanon = fs.existsSync(workspaceRoot) ? fs.realpathSync(path.resolve(workspaceRoot)) : path.resolve(workspaceRoot);
  const targetCanon = canonicalizeTarget(targetPath);
  const rel = path.relative(rootCanon, targetCanon);
  if (rel === '') return true;
  if (rel.startsWith('..') || path.isAbsolute(rel)) return false;
  return true;
}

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
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1) {
    throw new Error('INVALID_REVISION');
  }
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new Error('INVALID_TTL');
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
    revoked: false
  };
}

export function validateManagedBinding(binding, req = {}) {
  if (!binding || typeof binding !== 'object') return { ok: false, reason: 'MISSING_MANAGED_BINDING' };
  if (typeof binding.conversationId !== 'string' || !binding.conversationId) return { ok: false, reason: 'CORRUPTED_BINDING_CONVERSATION' };
  if (typeof binding.sessionId !== 'string' || !binding.sessionId) return { ok: false, reason: 'CORRUPTED_BINDING_SESSION' };
  if (typeof binding.workspaceRoot !== 'string' || !binding.workspaceRoot) return { ok: false, reason: 'CORRUPTED_BINDING_WORKSPACE' };
  if (typeof binding.contractId !== 'string' || !binding.contractId) return { ok: false, reason: 'CORRUPTED_BINDING_CONTRACT' };
  if (typeof binding.revision !== 'number' || !Number.isInteger(binding.revision) || binding.revision < 1) {
    return { ok: false, reason: 'CORRUPTED_BINDING_REVISION' };
  }
  if (typeof binding.expiresAtMs !== 'number' || !Number.isFinite(binding.expiresAtMs)) {
    return { ok: false, reason: 'CORRUPTED_BINDING_EXPIRY' };
  }
  if (binding.revoked === true) return { ok: false, reason: 'REVOKED_MANAGED_BINDING' };

  const nowMs = typeof req.nowMs === 'number' && Number.isFinite(req.nowMs) ? req.nowMs : Date.now();
  if (nowMs > binding.expiresAtMs) return { ok: false, reason: 'EXPIRED_MANAGED_BINDING' };

  if (!req.conversationId || req.conversationId !== binding.conversationId) return { ok: false, reason: 'CONVERSATION_MISMATCH' };
  if (!req.sessionId || req.sessionId !== binding.sessionId) return { ok: false, reason: 'SESSION_MISMATCH' };
  if (!req.workspaceRoot || path.resolve(req.workspaceRoot).toLowerCase() !== path.resolve(binding.workspaceRoot).toLowerCase()) {
    return { ok: false, reason: 'WORKSPACE_MISMATCH' };
  }
  if (typeof req.revision !== 'number' || req.revision !== binding.revision) return { ok: false, reason: 'STALE_REVISION' };
  if (!req.contractId || req.contractId !== binding.contractId) return { ok: false, reason: 'CONTRACT_MISMATCH' };

  return { ok: true, reason: 'BOUND' };
}

export function authorizeAction(binding, req) {
  if (!req || typeof req !== 'object' || !ACTION_TYPES.includes(req.actionType)) {
    return { allowed: false, reason: 'UNKNOWN_ACTION_TYPE' };
  }
  const check = validateManagedBinding(binding, req);
  if (!check.ok) return { allowed: false, reason: check.reason };

  if (!PROSPECTIVE_ALLOWED_PHASES.has(binding.phase)) {
    return { allowed: false, reason: 'INVALID_GOVERNANCE_PHASE' };
  }

  if (req.actionType === 'FINAL_COMPLETION') {
    const ev = req.acceptanceEvidence;
    if (
      !ev ||
      ev.sessionId !== binding.sessionId ||
      ev.revision !== binding.revision ||
      ev.contractId !== binding.contractId ||
      ev.frozenAcceptancePassed !== true
    ) {
      return { allowed: false, reason: 'ACCEPTANCE_EVIDENCE_REQUIRED_FOR_COMPLETION' };
    }
    return { allowed: true, reason: 'AUTHORIZED_COMPLETION' };
  }

  if (req.actionType === 'IMPLEMENTATION_WRITE') {
    if (!req.targetPath || typeof req.targetPath !== 'string') {
      return { allowed: false, reason: 'MISSING_TARGET_PATH' };
    }
    if (!isPathInsideRoot(req.targetPath, binding.workspaceRoot)) {
      return { allowed: false, reason: 'OUTSIDE_WORKSPACE_BOUNDARY' };
    }
    if (path.resolve(req.targetPath).toLowerCase().includes('frozen-acceptance')) {
      return { allowed: false, reason: 'FROZEN_ACCEPTANCE_MODIFICATION_PROHIBITED' };
    }
  }

  if (req.actionType === 'COMMAND_EXECUTION') {
    const spec = req.commandSpec;
    if (!spec || typeof spec !== 'object' || !ALLOWED_EXECUTABLES.has(spec.executable)) {
      return { allowed: false, reason: 'UNAPPROVED_COMMAND_SPEC' };
    }
    if (!spec.cwd || !isPathInsideRoot(spec.cwd, binding.workspaceRoot)) {
      return { allowed: false, reason: 'COMMAND_CWD_OUTSIDE_WORKSPACE' };
    }
    if (Array.isArray(spec.targetPaths)) {
      for (const tp of spec.targetPaths) {
        if (!isPathInsideRoot(tp, binding.workspaceRoot)) {
          return { allowed: false, reason: 'COMMAND_TARGET_OUTSIDE_WORKSPACE' };
        }
      }
    }
    const joinedArgs = Array.isArray(spec.args) ? spec.args.join(' ') : '';
    if (/[;&|`$<>]/.test(joinedArgs)) {
      return { allowed: false, reason: 'SHELL_METACHARACTERS_PROHIBITED' };
    }
  }

  return { allowed: true, reason: 'AUTHORIZED_PROSPECTIVE_ACTION' };
}
