import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const ACTION_TYPES = Object.freeze([
  'REQUIREMENT_INSPECTION', 'PLANNING', 'IMPLEMENTATION_WRITE',
  'COMMAND_EXECUTION', 'ACCEPTANCE_TESTING', 'REQUIREMENT_REVISION',
  'CONTRACT_RECOMPILATION', 'FINAL_COMPLETION'
]);
const SUPPORTED_HOOK_EVENTS = new Set(['PreToolUse', 'PreInvocation']);

export function canonicalizeNearestAncestor(targetPath) {
  let curr = path.resolve(targetPath);
  const tail = [];
  while (!fs.existsSync(curr)) {
    try {
      if (fs.lstatSync(curr).isSymbolicLink()) {
        return null; // Dangling symlink rejected
      }
    } catch { /* not a symlink */ }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    tail.unshift(path.basename(curr));
    curr = parent;
  }
  if (!fs.existsSync(curr)) return null;
  const base = fs.realpathSync(curr);
  return path.join(base, ...tail);
}

export function isPathInsideRoot(targetPath, workspaceRoot) {
  if (!targetPath || !workspaceRoot || !fs.existsSync(workspaceRoot)) return false;
  const rootCanon = fs.realpathSync(path.resolve(workspaceRoot));
  const targetCanon = canonicalizeNearestAncestor(targetPath);
  if (!targetCanon) return false;
  const rel = path.relative(rootCanon, targetCanon);
  if (rel === '') return true;
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

export class PersistentGovernanceAuthority {
  constructor({ stateFilePath, operatorSecret, expectedOperatorId, clock = () => Date.now() }) {
    if (!stateFilePath || !operatorSecret || !expectedOperatorId) throw new Error('AUTHORITY_CONFIG_REQUIRED');
    this.stateFilePath = path.resolve(stateFilePath);
    this.operatorSecret = operatorSecret;
    this.expectedOperatorId = expectedOperatorId;
    this.clock = clock;
    this.state = this._loadState();
  }

  _loadState() {
    if (!fs.existsSync(this.stateFilePath)) {
      return { bindings: {}, evidenceStore: {}, seenNonces: [] };
    }
    const raw = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf8'));
    const expectedHmac = crypto.createHmac('sha256', this.operatorSecret).update(JSON.stringify(raw.data)).digest('hex');
    if (raw.hmac !== expectedHmac) throw new Error('CORRUPTED_PERSISTENT_STATE_HMAC');
    return raw.data;
  }

  _saveState() {
    fs.mkdirSync(path.dirname(this.stateFilePath), { recursive: true });
    const hmac = crypto.createHmac('sha256', this.operatorSecret).update(JSON.stringify(this.state)).digest('hex');
    const tmp = `${this.stateFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ data: this.state, hmac }, null, 2), 'utf8');
    fs.renameSync(tmp, this.stateFilePath);
  }

  registerConversation({ conversationId, sessionId, workspaceRoot, revision = 1, contractId, ttlMs = 3600_000 }) {
    if (!conversationId || !sessionId || !workspaceRoot || !contractId) throw new Error('MISSING_REQUIRED_BINDING_FIELDS');
    if (!Number.isInteger(revision) || revision < 1) throw new Error('INVALID_REVISION');
    if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('INVALID_TTL');
    if (this.state.bindings[conversationId]) throw new Error('BINDING_ALREADY_EXISTS_USE_REAUTHORIZE');
    const now = this.clock();
    const binding = {
      conversationId, sessionId, workspaceRoot: path.resolve(workspaceRoot),
      revision, contractId, phase: 'AUTHORIZED', contractValid: true,
      createdAtMs: now, expiresAtMs: now + ttlMs, revoked: false
    };
    this.state.bindings[conversationId] = binding;
    this._saveState();
    return { ...binding };
  }

  executeAndRecordAcceptance({ conversationId, scriptPath, expectedScriptSha256 }) {
    const binding = this.state.bindings[conversationId];
    if (!binding) throw new Error('UNKNOWN_CONVERSATION');
    if (!fs.existsSync(scriptPath) || !isPathInsideRoot(scriptPath, binding.workspaceRoot)) {
      throw new Error('INVALID_ACCEPTANCE_SCRIPT_PATH');
    }
    const actualSha = crypto.createHash('sha256').update(fs.readFileSync(scriptPath)).digest('hex');
    if (expectedScriptSha256 && actualSha !== expectedScriptSha256) throw new Error('ACCEPTANCE_SCRIPT_HASH_MISMATCH');
    let stdout = '';
    let exitCode = 0;
    try {
      stdout = execFileSync('node', [scriptPath], { cwd: binding.workspaceRoot, encoding: 'utf8' });
    } catch (err) {
      exitCode = err.status ?? 1;
      stdout = err.stdout || '';
    }
    const key = `${binding.sessionId}:${binding.revision}:${binding.contractId}`;
    this.state.evidenceStore[key] = {
      sessionId: binding.sessionId, revision: binding.revision, contractId: binding.contractId,
      scriptSha256: actualSha, exitCode, frozenAcceptancePassed: exitCode === 0,
      stdoutDigest: crypto.createHash('sha256').update(stdout).digest('hex'),
      recordedAtMs: this.clock()
    };
    this._saveState();
    return { ...this.state.evidenceStore[key] };
  }

  recalibrateRequirement(conversationId, nodes, revisedId) {
    const binding = this.state.bindings[conversationId];
    if (!binding) throw new Error('UNKNOWN_CONVERSATION');
    binding.phase = 'STALE';
    binding.contractValid = false;
    binding.revision += 1;
    this._saveState();
    return { binding: { ...binding }, revisedId };
  }

  authorizeAction(req) {
    if (!req || typeof req !== 'object' || !ACTION_TYPES.includes(req.actionType)) return { allowed: false, reason: 'UNKNOWN_ACTION_TYPE' };
    const binding = this.state.bindings[req.conversationId];
    if (!binding) return { allowed: false, reason: 'MISSING_MANAGED_BINDING' };
    if (typeof binding.expiresAtMs !== 'number' || !Number.isFinite(binding.expiresAtMs)) return { allowed: false, reason: 'CORRUPTED_BINDING_EXPIRY' };
    if (binding.revoked) return { allowed: false, reason: 'REVOKED_MANAGED_BINDING' };
    if (this.clock() > binding.expiresAtMs) return { allowed: false, reason: 'EXPIRED_MANAGED_BINDING' };
    if (binding.phase === 'STALE' || !binding.contractValid) return { allowed: false, reason: 'STALE_AUTHORIZATION_REQUIRES_REAUTHORIZATION' };
    if (req.sessionId !== binding.sessionId) return { allowed: false, reason: 'SESSION_MISMATCH' };
    if (req.revision !== binding.revision) return { allowed: false, reason: 'STALE_REVISION' };
    if (req.contractId !== binding.contractId) return { allowed: false, reason: 'CONTRACT_MISMATCH' };

    if (req.actionType === 'FINAL_COMPLETION') {
      const ev = this.state.evidenceStore[`${binding.sessionId}:${binding.revision}:${binding.contractId}`];
      if (!ev || ev.frozenAcceptancePassed !== true) return { allowed: false, reason: 'TRUSTED_ACCEPTANCE_EVIDENCE_REQUIRED' };
      return { allowed: true, reason: 'AUTHORIZED_COMPLETION' };
    }

    if (req.actionType === 'IMPLEMENTATION_WRITE') {
      if (!req.targetPath || !isPathInsideRoot(req.targetPath, binding.workspaceRoot)) return { allowed: false, reason: 'OUTSIDE_WORKSPACE_BOUNDARY' };
    }

    if (req.actionType === 'COMMAND_EXECUTION') {
      const spec = req.commandSpec;
      if (!spec || spec.executable !== 'node' || spec.operation !== 'NODE_TEST' || !spec.scriptPath || !fs.existsSync(spec.scriptPath)) {
        return { allowed: false, reason: 'UNAPPROVED_OR_MISSING_SCRIPT' };
      }
      if (!isPathInsideRoot(spec.cwd, binding.workspaceRoot) || !isPathInsideRoot(spec.scriptPath, binding.workspaceRoot)) {
        return { allowed: false, reason: 'COMMAND_OUTSIDE_WORKSPACE' };
      }
    }

    return { allowed: true, reason: 'AUTHORIZED_PROSPECTIVE_ACTION' };
  }

  evaluateRuntimeHook(hookEvent) {
    if (!hookEvent || typeof hookEvent !== 'object') return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'FAIL_CLOSED_MISSING_HOOK_EVENT' };
    if (this.state.bindings[hookEvent.conversationId] && hookEvent.managed === false) {
      return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MANAGED_DOWNGRADE_PROHIBITED' };
    }
    if (hookEvent.managed === false) return { decision: 'allow', mode: 'OBSERVATION', reason: 'unmanaged_conversation' };
    if (!SUPPORTED_HOOK_EVENTS.has(hookEvent.eventType) || !hookEvent.actionType) {
      return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MALFORMED_MANAGED_HOOK_EVENT' };
    }
    const res = this.authorizeAction(hookEvent);
    return { decision: res.allowed ? 'allow' : 'deny', mode: 'ENFORCEMENT', reason: res.reason };
  }

  verifyOperatorConfirmation(conf, expected) {
    if (!conf || typeof conf !== 'object') return { ok: false, reason: 'MISSING_CONFIRMATION' };
    if (conf.operatorId !== this.expectedOperatorId) return { ok: false, reason: 'OPERATOR_IDENTITY_MISMATCH' };
    if (typeof conf.expiresAtMs !== 'number' || !Number.isFinite(conf.expiresAtMs) || this.clock() > conf.expiresAtMs) return { ok: false, reason: 'EXPIRED_CONFIRMATION' };
    if (!conf.nonce || this.state.seenNonces.includes(conf.nonce)) return { ok: false, reason: 'REPLAYED_OR_MISSING_NONCE' };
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
    this.state.seenNonces.push(conf.nonce);
    this._saveState();
    return { ok: true, reason: 'VERIFIED_OPERATOR_CONFIRMATION' };
  }

  checkIntentTransition({ originalIntent, proposedIntent, originalDomain, proposedDomain, revision, approval }) {
    if (originalDomain === proposedDomain && originalIntent === proposedIntent) return { allowed: true, reason: 'UNCHANGED' };
    if (!approval || !approval.hmac) return { allowed: false, reason: 'UNVERIFIED_TRANSITION_APPROVAL' };
    const expectedHmac = crypto.createHmac('sha256', this.operatorSecret).update(JSON.stringify({
      originalIntent, proposedIntent, originalDomain, proposedDomain, revision
    })).digest('hex');
    if (approval.hmac !== expectedHmac) return { allowed: false, reason: 'INVALID_TRANSITION_APPROVAL_HMAC' };
    return { allowed: true, reason: 'VERIFIED_OPERATOR_TRANSITION' };
  }
}
