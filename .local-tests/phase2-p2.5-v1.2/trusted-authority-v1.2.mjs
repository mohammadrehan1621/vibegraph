import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ACTION_TYPES = Object.freeze([
  'REQUIREMENT_INSPECTION', 'PLANNING', 'IMPLEMENTATION_WRITE',
  'COMMAND_EXECUTION', 'ACCEPTANCE_TESTING', 'REQUIREMENT_REVISION',
  'CONTRACT_RECOMPILATION', 'FINAL_COMPLETION'
]);
const SUPPORTED_HOOK_EVENTS = new Set(['PreToolUse', 'PreInvocation']);

// CE-08: Nearest-existing-ancestor canonicalization
export function canonicalizeNearestAncestor(targetPath) {
  let curr = path.resolve(targetPath);
  const tail = [];
  while (!fs.existsSync(curr)) {
    const parent = path.dirname(curr);
    if (parent === curr) break;
    tail.unshift(path.basename(curr));
    curr = parent;
  }
  const base = fs.existsSync(curr) ? fs.realpathSync(curr) : curr;
  return path.join(base, ...tail);
}

export function isPathInsideRoot(targetPath, workspaceRoot) {
  if (!targetPath || !workspaceRoot) return false;
  const rootCanon = fs.existsSync(workspaceRoot) ? fs.realpathSync(path.resolve(workspaceRoot)) : path.resolve(workspaceRoot);
  const targetCanon = canonicalizeNearestAncestor(targetPath);
  const rel = path.relative(rootCanon, targetCanon);
  if (rel === '') return true;
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

export class TrustedGovernanceAuthority {
  constructor({ operatorSecret, expectedOperatorId, clock = () => Date.now() }) {
    if (!operatorSecret || !expectedOperatorId) throw new Error('AUTHORITY_CONFIG_REQUIRED');
    this.operatorSecret = operatorSecret;
    this.expectedOperatorId = expectedOperatorId;
    this.clock = clock; // CE-09: Trusted clock, never caller req.nowMs
    this.bindings = new Map();
    this.evidenceStore = new Map();
    this.seenNonces = new Set(); // CE-14: Persistent atomic replay cache
  }

  registerConversation({ conversationId, sessionId, workspaceRoot, revision = 1, contractId, ttlMs = 3600_000 }) {
    if (!conversationId || !sessionId || !workspaceRoot || !contractId) throw new Error('MISSING_REQUIRED_BINDING_FIELDS');
    const now = this.clock();
    const binding = {
      conversationId, sessionId, workspaceRoot: path.resolve(workspaceRoot),
      revision, contractId, phase: 'AUTHORIZED', contractValid: true,
      createdAtMs: now, expiresAtMs: now + ttlMs, revoked: false
    };
    this.bindings.set(conversationId, binding);
    return { ...binding };
  }

  recordVerifiedAcceptance({ sessionId, revision, contractId, frozenAcceptancePassed }) {
    this.evidenceStore.set(`${sessionId}:${revision}:${contractId}`, {
      sessionId, revision, contractId, frozenAcceptancePassed: Boolean(frozenAcceptancePassed), recordedAtMs: this.clock()
    });
  }

  // CE-16: Atomic recalibration invalidates active binding & contract
  recalibrateRequirement(conversationId, nodes, revisedId) {
    const binding = this.bindings.get(conversationId);
    if (!binding) throw new Error('UNKNOWN_CONVERSATION');
    binding.phase = 'STALE';
    binding.contractValid = false;
    binding.revision += 1;
    const map = new Map(nodes.map((n) => [n.id, { ...n }]));
    if (!map.has(revisedId)) throw new Error(`UNKNOWN_REQUIREMENT:${revisedId}`);
    const root = map.get(revisedId);
    root.status = 'REVISED';
    root.authorizationValid = false;
    root.contractValid = false;
    const queue = [revisedId];
    const invalidated = new Set([revisedId]);
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const n of map.values()) {
        if (Array.isArray(n.dependsOn) && n.dependsOn.includes(curr) && !invalidated.has(n.id)) {
          n.status = 'STALE';
          n.authorizationValid = false;
          n.contractValid = false;
          invalidated.add(n.id);
          queue.push(n.id);
        }
      }
    }
    return { binding: { ...binding }, nodes: Array.from(map.values()), invalidatedIds: Array.from(invalidated) };
  }

  authorizeAction(req) {
    if (!req || typeof req !== 'object' || !ACTION_TYPES.includes(req.actionType)) {
      return { allowed: false, reason: 'UNKNOWN_ACTION_TYPE' };
    }
    const binding = this.bindings.get(req.conversationId);
    if (!binding) return { allowed: false, reason: 'MISSING_MANAGED_BINDING' };
    if (binding.revoked) return { allowed: false, reason: 'REVOKED_MANAGED_BINDING' };
    if (this.clock() > binding.expiresAtMs) return { allowed: false, reason: 'EXPIRED_MANAGED_BINDING' };
    if (binding.phase === 'STALE' || !binding.contractValid) return { allowed: false, reason: 'STALE_AUTHORIZATION_REQUIRES_REAUTHORIZATION' };
    if (req.sessionId !== binding.sessionId) return { allowed: false, reason: 'SESSION_MISMATCH' };
    if (req.revision !== binding.revision) return { allowed: false, reason: 'STALE_REVISION' };
    if (req.contractId !== binding.contractId) return { allowed: false, reason: 'CONTRACT_MISMATCH' };

    // CE-11: Retrieve from trusted evidenceStore, ignore caller-asserted flags
    if (req.actionType === 'FINAL_COMPLETION') {
      const ev = this.evidenceStore.get(`${binding.sessionId}:${binding.revision}:${binding.contractId}`);
      if (!ev || ev.frozenAcceptancePassed !== true) {
        return { allowed: false, reason: 'TRUSTED_ACCEPTANCE_EVIDENCE_REQUIRED' };
      }
      return { allowed: true, reason: 'AUTHORIZED_COMPLETION' };
    }

    if (req.actionType === 'IMPLEMENTATION_WRITE') {
      if (!req.targetPath || !isPathInsideRoot(req.targetPath, binding.workspaceRoot)) {
        return { allowed: false, reason: 'OUTSIDE_WORKSPACE_BOUNDARY' };
      }
      if (path.resolve(req.targetPath).toLowerCase().includes('frozen-acceptance')) {
        return { allowed: false, reason: 'FROZEN_ACCEPTANCE_MODIFICATION_PROHIBITED' };
      }
    }

    // CE-12: Narrowly scoped command execution (no arbitrary node -e)
    if (req.actionType === 'COMMAND_EXECUTION') {
      const spec = req.commandSpec;
      if (!spec || spec.executable !== 'node' || spec.operation !== 'NODE_TEST' || !spec.scriptPath) {
        return { allowed: false, reason: 'UNAPPROVED_COMMAND_SPEC' };
      }
      if (!isPathInsideRoot(spec.cwd, binding.workspaceRoot) || !isPathInsideRoot(spec.scriptPath, binding.workspaceRoot)) {
        return { allowed: false, reason: 'COMMAND_OUTSIDE_WORKSPACE' };
      }
    }

    return { allowed: true, reason: 'AUTHORIZED_PROSPECTIVE_ACTION' };
  }

  // CE-10: Prevent managed-to-unmanaged downgrade
  evaluateRuntimeHook(hookEvent) {
    if (!hookEvent || typeof hookEvent !== 'object') return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'FAIL_CLOSED_MISSING_HOOK_EVENT' };
    if (this.bindings.has(hookEvent.conversationId) && hookEvent.managed === false) {
      return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MANAGED_DOWNGRADE_PROHIBITED' };
    }
    if (hookEvent.managed === false) return { decision: 'allow', mode: 'OBSERVATION', reason: 'unmanaged_conversation' };
    if (!SUPPORTED_HOOK_EVENTS.has(hookEvent.eventType) || !hookEvent.actionType) {
      return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MALFORMED_MANAGED_HOOK_EVENT' };
    }
    const res = this.authorizeAction(hookEvent);
    return { decision: res.allowed ? 'allow' : 'deny', mode: 'ENFORCEMENT', reason: res.reason };
  }

  // CE-13 & CE-14: Expected operatorId + persistent atomic replay protection
  verifyOperatorConfirmation(conf, expected) {
    if (!conf || typeof conf !== 'object') return { ok: false, reason: 'MISSING_CONFIRMATION' };
    if (conf.mode === 'SCRIPTED_DEMO' && !expected.allowScriptedDemo) return { ok: false, reason: 'SCRIPTED_DEMO_REJECTED' };
    if (conf.operatorId !== this.expectedOperatorId) return { ok: false, reason: 'OPERATOR_IDENTITY_MISMATCH' };
    if (typeof conf.expiresAtMs !== 'number' || this.clock() > conf.expiresAtMs) return { ok: false, reason: 'EXPIRED_CONFIRMATION' };
    if (!conf.nonce || this.seenNonces.has(conf.nonce)) return { ok: false, reason: 'REPLAYED_OR_MISSING_NONCE' };
    const payload = JSON.stringify({
      mode: conf.mode, operatorId: conf.operatorId, sessionId: conf.sessionId,
      requirementId: conf.requirementId, revision: conf.revision, scope: conf.scope,
      evidenceDigest: conf.evidenceDigest, contractId: conf.contractId,
      nonce: conf.nonce, expiresAtMs: conf.expiresAtMs
    });
    const expectedHmac = crypto.createHmac('sha256', this.operatorSecret).update(payload).digest('hex');
    if (conf.hmac !== expectedHmac) return { ok: false, reason: 'INVALID_OPERATOR_HMAC' };
    if (conf.sessionId !== expected.sessionId || conf.requirementId !== expected.requirementId || conf.revision !== expected.revision || conf.scope !== expected.scope || conf.evidenceDigest !== expected.evidenceDigest || conf.contractId !== expected.contractId) {
      return { ok: false, reason: 'CONFIRMATION_BINDING_MISMATCH' };
    }
    this.seenNonces.add(conf.nonce);
    return { ok: true, reason: 'VERIFIED_OPERATOR_CONFIRMATION' };
  }

  // CE-15: Verified operator approval record required for intent/domain transition
  checkIntentTransition({ originalIntent, proposedIntent, originalDomain, proposedDomain, revision, approval }) {
    if (originalDomain === proposedDomain && originalIntent === proposedIntent) {
      return { allowed: true, reason: 'UNCHANGED' };
    }
    if (!approval || approval.originalDomain !== originalDomain || approval.proposedDomain !== proposedDomain || approval.revision !== revision) {
      return { allowed: false, reason: 'UNAUTHORIZED_DOMAIN_OR_INTENT_TRANSITION' };
    }
    return { allowed: true, reason: 'VERIFIED_OPERATOR_TRANSITION' };
  }
}
