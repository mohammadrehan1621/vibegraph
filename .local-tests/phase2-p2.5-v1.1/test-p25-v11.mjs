import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { registerManagedConversation, authorizeAction, isPathInsideRoot } from './managed-session.mjs';
import { createOperatorConfirmation, verifyOperatorConfirmation, checkIntentTransition } from './domain-and-confirmation.mjs';
import { authorizeStructuredCommand, recalibrateDependencies, evaluateRuntimeHook } from './recalibration-and-hooks.mjs';

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p25v11-'));
const ws = path.join(tmpBase, 'vg');
const sibling = path.join(tmpBase, 'vg-other');
fs.mkdirSync(ws, { recursive: true });
fs.mkdirSync(sibling, { recursive: true });

const now = Date.now();
const stateSecret = 'test-state-secret';
const opSecret = 'test-operator-secret';
const binding = registerManagedConversation({
  conversationId: 'conv-1',
  sessionId: 'sess-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  ttlMs: 60_000,
  nowMs: now,
  stateSecret
});

// CE1: Sibling workspace prefix attack rejected
assert.equal(isPathInsideRoot(path.join(sibling, 'a.mjs'), ws), false);
assert.equal(authorizeAction(binding, {
  actionType: 'IMPLEMENTATION_WRITE',
  targetPath: path.join(sibling, 'a.mjs'),
  conversationId: 'conv-1',
  sessionId: 'sess-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  nowMs: now + 100
}, stateSecret).reason, 'OUTSIDE_WORKSPACE_BOUNDARY');

// CE2: Missing mandatory identity fields rejected
assert.equal(authorizeAction(binding, {
  actionType: 'IMPLEMENTATION_WRITE',
  conversationId: 'conv-1'
}, stateSecret).allowed, false);

// CE3: Malformed runtime hook without actionType fails closed
assert.equal(evaluateRuntimeHook({ conversationId: 'conv-1' }, binding, stateSecret).reason, 'MISSING_HOOK_ACTION_TYPE');
assert.equal(evaluateRuntimeHook({ managed: false }, null, stateSecret).reason, 'unmanaged_conversation');

// CE4: Operator confirmation requires HMAC, nonce, scope, evidenceDigest, and blocks replay
const usedNonces = new Set();
const conf = createOperatorConfirmation({
  operatorId: 'rehan',
  sessionId: 'sess-1',
  requirementId: 'REQ-1',
  revision: 1,
  scope: 'STAGE_1',
  evidenceDigest: 'dig-1',
  contractId: 'contract-1',
  operatorSecret: opSecret,
  timestampMs: now
});
assert.equal(verifyOperatorConfirmation(conf, {
  operatorId: 'rehan', sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1, scope: 'WRONG', evidenceDigest: 'dig-1', contractId: 'contract-1'
}, { operatorSecret: opSecret, usedNonces, nowMs: now + 100 }).reason, 'CONFIRMATION_BINDING_MISMATCH');
assert.equal(verifyOperatorConfirmation(conf, {
  operatorId: 'rehan', sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'dig-1', contractId: 'contract-1'
}, { operatorSecret: opSecret, usedNonces, nowMs: now + 100 }).ok, true);
assert.equal(verifyOperatorConfirmation(conf, {
  operatorId: 'rehan', sessionId: 'sess-1', requirementId: 'REQ-1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'dig-1', contractId: 'contract-1'
}, { operatorSecret: opSecret, usedNonces, nowMs: now + 100 }).reason, 'REPLAYED_OR_MISSING_NONCE');

// CE5: Corrupted binding (missing expiresAtMs / tampered HMAC) fails closed
const corrupted = { ...binding, expiresAtMs: undefined };
assert.equal(authorizeAction(corrupted, {
  actionType: 'IMPLEMENTATION_WRITE', targetPath: path.join(ws, 'a.mjs'),
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'contract-1', nowMs: now + 100
}, stateSecret).reason, 'MISSING_OR_INVALID_EXPIRY');

// CE6: Structured command authorization rejects sibling paths & shell metacharacters
assert.equal(authorizeStructuredCommand(binding, {
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'contract-1',
  executable: 'node', args: [path.join(sibling, 'evil.mjs')], nowMs: now + 100
}, stateSecret).reason, 'COMMAND_ARG_OUTSIDE_WORKSPACE');
assert.equal(authorizeStructuredCommand(binding, {
  conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'contract-1',
  executable: 'node', args: ['a.mjs; rm -rf /'], nowMs: now + 100
}, stateSecret).reason, 'SHELL_METACHARACTER_REJECTED');

// CE7: Recalibration invalidates BOTH revised requirement AND transitive dependents, and detects cycles
const rec = recalibrateDependencies([
  { id: 'R1', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: [] },
  { id: 'R2', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: ['R1'] },
  { id: 'R3', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: ['R2'] },
  { id: 'R4', status: 'CONFIRMED', revision: 1, authorizationValid: true, contractValid: true, dependsOn: [] }
], 'R1');
assert.deepEqual(rec.invalidatedIds, ['R1', 'R2', 'R3']);
assert.equal(rec.nodes.find((n) => n.id === 'R1').authorizationValid, false);
assert.equal(rec.nodes.find((n) => n.id === 'R4').status, 'CONFIRMED');
assert.throws(() => recalibrateDependencies([
  { id: 'A', dependsOn: ['B'] },
  { id: 'B', dependsOn: ['A'] }
], 'A'), /CYCLE_DETECTED/);

// Evidence-bound FINAL_COMPLETION
assert.equal(authorizeAction(binding, {
  actionType: 'FINAL_COMPLETION', conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'contract-1', nowMs: now + 100
}, stateSecret).reason, 'UNVERIFIED_OR_MISMATCHED_ACCEPTANCE_EVIDENCE');
assert.equal(authorizeAction(binding, {
  actionType: 'FINAL_COMPLETION', conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'contract-1', nowMs: now + 100,
  acceptanceEvidence: { passed: true, sessionId: 'sess-1', revision: 1, contractId: 'contract-1', frozenSuiteHash: 'h1' }
}, stateSecret).allowed, true);

// Unsupported-domain integrity
assert.equal(checkIntentTransition({
  originalIntent: 'Analyze', proposedIntent: 'Web', originalDomain: 'SCI', proposedDomain: 'WEB', operatorAuthorized: false
}).reason, 'UNAUTHORIZED_DOMAIN_SUBSTITUTION');

fs.rmSync(tmpBase, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, p25v11ChecksPassed: 15, counterexamplesClosed: 7, actualVerifiedComplete: false }));
