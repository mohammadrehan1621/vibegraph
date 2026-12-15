import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isPathInsideRoot, registerManagedConversation, validateManagedBinding, authorizeAction } from './managed-session-v1.1.mjs';
import { createOperatorConfirmation, verifyOperatorConfirmation, checkIntentTransition } from './domain-and-confirmation-v1.1.mjs';
import { recalibrateDependencies, evaluateRuntimeHook } from './recalibration-and-hooks-v1.1.mjs';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p25v11-'));
const ws = path.join(tmpRoot, 'vg');
const sibling = path.join(tmpRoot, 'vg-other');
fs.mkdirSync(ws, { recursive: true });
fs.mkdirSync(sibling, { recursive: true });

const now = Date.now();
const binding = registerManagedConversation({
  conversationId: 'conv-1',
  sessionId: 'sess-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'c-1',
  ttlMs: 60_000,
  nowMs: now
});

// CE-1: Sibling workspace prefix & parent traversal rejected
assert.equal(isPathInsideRoot(path.join(sibling, 'a.mjs'), ws), false);
assert.equal(isPathInsideRoot(path.join(ws, '..', 'vg-other', 'a.mjs'), ws), false);
assert.equal(isPathInsideRoot(path.join(ws, 'src', 'newfile.mjs'), ws), true);
assert.equal(authorizeAction(binding, {
  actionType: 'IMPLEMENTATION_WRITE',
  targetPath: path.join(sibling, 'a.mjs'),
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', nowMs: now + 100
}).reason, 'OUTSIDE_WORKSPACE_BOUNDARY');

// CE-2: Missing identity fields rejected
assert.equal(authorizeAction(binding, { actionType: 'IMPLEMENTATION_WRITE' }).reason, 'CONVERSATION_MISMATCH');
assert.equal(authorizeAction(binding, {
  actionType: 'IMPLEMENTATION_WRITE',
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', nowMs: now + 100
}).reason, 'MISSING_TARGET_PATH');

// CE-3: Malformed runtime hooks fail closed; unmanaged preserved
assert.equal(evaluateRuntimeHook({ eventType: 'PreToolUse' }, binding).reason, 'MISSING_ACTION_TYPE_IN_MANAGED_HOOK');
assert.equal(evaluateRuntimeHook({ eventType: 'UnknownEvent', actionType: 'IMPLEMENTATION_WRITE' }, binding).reason, 'UNSUPPORTED_HOOK_EVENT_TYPE');
assert.equal(evaluateRuntimeHook({ managed: false }, null).reason, 'unmanaged_conversation');

// CE-4: Operator confirmation HMAC + scope + digest + replay protection
const secret = 'operator-only-secret-key';
const seenNonces = new Set();
const conf = createOperatorConfirmation({
  operatorId: 'rehan', sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1,
  scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'c-1', nowMs: now, operatorSecret: secret
});
assert.equal(verifyOperatorConfirmation(conf, {
  sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1, scope: 'WRONG_SCOPE', evidenceDigest: 'ev-1', contractId: 'c-1'
}, { operatorSecret: secret, seenNonces, nowMs: now + 100 }).reason, 'CONFIRMATION_BINDING_MISMATCH');
assert.equal(verifyOperatorConfirmation(conf, {
  sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'c-1'
}, { operatorSecret: secret, seenNonces, nowMs: now + 100 }).ok, true);
assert.equal(verifyOperatorConfirmation(conf, {
  sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'c-1'
}, { operatorSecret: secret, seenNonces, nowMs: now + 100 }).reason, 'REPLAYED_OR_MISSING_NONCE');

// CE-5: Corrupted binding state (missing expiry) fails closed
const corrupted = { ...binding };
delete corrupted.expiresAtMs;
assert.equal(validateManagedBinding(corrupted, { conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1' }).reason, 'CORRUPTED_BINDING_EXPIRY');

// CE-6: Structured command authorization rejects unauthorized targets & metacharacters
assert.equal(authorizeAction(binding, {
  actionType: 'COMMAND_EXECUTION',
  commandSpec: { executable: 'node', args: ['--test'], cwd: sibling },
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', nowMs: now + 100
}).reason, 'COMMAND_CWD_OUTSIDE_WORKSPACE');
assert.equal(authorizeAction(binding, {
  actionType: 'COMMAND_EXECUTION',
  commandSpec: { executable: 'node', args: ['a.mjs; rm -rf /'], cwd: ws },
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', nowMs: now + 100
}).reason, 'SHELL_METACHARACTERS_PROHIBITED');

// CE-7: Recalibration invalidates revised requirement's own authorization & contract + dependents
const rec = recalibrateDependencies([
  { id: 'R1', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: [] },
  { id: 'R2', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: ['R1'] },
  { id: 'R3', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: [] }
], 'R1');
assert.equal(rec.nodes.find((n) => n.id === 'R1').authorizationValid, false);
assert.equal(rec.nodes.find((n) => n.id === 'R1').contractValid, false);
assert.equal(rec.nodes.find((n) => n.id === 'R2').status, 'STALE');
assert.equal(rec.nodes.find((n) => n.id === 'R3').status, 'CONFIRMED');

// Evidence-bound FINAL_COMPLETION
assert.equal(authorizeAction(binding, {
  actionType: 'FINAL_COMPLETION',
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', nowMs: now + 100,
  acceptanceEvidence: { sessionId: 'sess-1', revision: 1, contractId: 'c-1', frozenAcceptancePassed: true }
}).allowed, true);

// Unsupported-domain integrity
assert.equal(checkIntentTransition({
  originalIntent: 'Scientific compute', proposedIntent: 'Website', originalDomain: 'SCIENTIFIC', proposedDomain: 'WEB', operatorAuthorized: false
}).reason, 'UNAUTHORIZED_DOMAIN_SUBSTITUTION');

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, p25v11ChecksPassed: 18, counterexamplesClosed: 7, actualVerifiedComplete: false }));
