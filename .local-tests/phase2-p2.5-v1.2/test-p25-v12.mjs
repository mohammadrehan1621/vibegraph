import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TrustedGovernanceAuthority, isPathInsideRoot } from './trusted-authority-v1.2.mjs';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p25v12-'));
const ws = path.join(tmpRoot, 'ws');
const outside = path.join(tmpRoot, 'outside');
fs.mkdirSync(ws, { recursive: true });
fs.mkdirSync(outside, { recursive: true });

let now = 1_700_000_000_000;
const auth = new TrustedGovernanceAuthority({ operatorSecret: 'op-secret', expectedOperatorId: 'rehan', clock: () => now });
auth.registerConversation({ conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', ttlMs: 60_000 });

// CE-08: Nested nonexistent path under outside symlink/junction or sibling
assert.equal(isPathInsideRoot(path.join(outside, 'nested', 'new.mjs'), ws), false);
assert.equal(isPathInsideRoot(path.join(ws, 'nested', 'deep', 'new.mjs'), ws), true);

// CE-09: Caller req.nowMs ignored; trusted clock enforces expiry
now += 70_000;
assert.equal(auth.authorizeAction({
  actionType: 'IMPLEMENTATION_WRITE', conversationId: 'conv-1', sessionId: 'sess-1',
  revision: 1, contractId: 'c-1', targetPath: path.join(ws, 'a.mjs'), nowMs: 1_700_000_001_000
}).reason, 'EXPIRED_MANAGED_BINDING');

// Reset clock & re-register
now = 1_700_000_000_000;
auth.registerConversation({ conversationId: 'conv-1', sessionId: 'sess-1', workspaceRoot: ws, revision: 1, contractId: 'c-1', ttlMs: 60_000 });

// CE-10: Managed-to-unmanaged downgrade rejected
assert.equal(auth.evaluateRuntimeHook({ conversationId: 'conv-1', managed: false }).reason, 'MANAGED_DOWNGRADE_PROHIBITED');
assert.equal(auth.evaluateRuntimeHook({ conversationId: 'unmanaged-1', managed: false }).reason, 'unmanaged_conversation');

// CE-11: Caller-asserted acceptanceEvidence ignored; trusted evidenceStore required
assert.equal(auth.authorizeAction({
  actionType: 'FINAL_COMPLETION', conversationId: 'conv-1', sessionId: 'sess-1', revision: 1, contractId: 'c-1',
  acceptanceEvidence: { sessionId: 'sess-1', revision: 1, contractId: 'c-1', frozenAcceptancePassed: true }
}).reason, 'TRUSTED_ACCEPTANCE_EVIDENCE_REQUIRED');
auth.recordVerifiedAcceptance({ sessionId: 'sess-1', revision: 1, contractId: 'c-1', frozenAcceptancePassed: true });
assert.equal(auth.authorizeAction({
  actionType: 'FINAL_COMPLETION', conversationId: 'conv-1', sessionId: 'sess-1', revision: 1, contractId: 'c-1'
}).allowed, true);

// CE-12: Arbitrary node -e rejected; scoped NODE_TEST allowed
assert.equal(auth.authorizeAction({
  actionType: 'COMMAND_EXECUTION', conversationId: 'conv-1', sessionId: 'sess-1', revision: 1, contractId: 'c-1',
  commandSpec: { executable: 'node', args: ['-e', 'process.exit(0)'], cwd: ws }
}).reason, 'UNAPPROVED_COMMAND_SPEC');
assert.equal(auth.authorizeAction({
  actionType: 'COMMAND_EXECUTION', conversationId: 'conv-1', sessionId: 'sess-1', revision: 1, contractId: 'c-1',
  commandSpec: { executable: 'node', operation: 'NODE_TEST', scriptPath: path.join(ws, 'test.mjs'), cwd: ws }
}).allowed, true);

// CE-13 & CE-14: Operator identity check + persistent atomic replay protection
const makeConf = (operatorId, nonce = 'n-1') => {
  const expiresAtMs = now + 30_000;
  const payload = JSON.stringify({
    mode: 'OPERATOR_ATTESTED', operatorId, sessionId: 'sess-1', requirementId: 'R1',
    revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'c-1', nonce, expiresAtMs
  });
  const hmac = crypto.createHmac('sha256', 'op-secret').update(payload).digest('hex');
  return { mode: 'OPERATOR_ATTESTED', operatorId, sessionId: 'sess-1', requirementId: 'R1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'c-1', nonce, expiresAtMs, hmac };
};
const expected = { sessionId: 'sess-1', requirementId: 'R1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'c-1' };
assert.equal(auth.verifyOperatorConfirmation(makeConf('wrong-op'), expected).reason, 'OPERATOR_IDENTITY_MISMATCH');
assert.equal(auth.verifyOperatorConfirmation(makeConf('rehan', 'n-2'), expected).ok, true);
assert.equal(auth.verifyOperatorConfirmation(makeConf('rehan', 'n-2'), expected).reason, 'REPLAYED_OR_MISSING_NONCE');

// CE-15: Intent transition requires verified approval record
assert.equal(auth.checkIntentTransition({
  originalIntent: 'A', proposedIntent: 'B', originalDomain: 'SCI', proposedDomain: 'WEB', revision: 1, operatorAuthorized: true
}).reason, 'UNAUTHORIZED_DOMAIN_OR_INTENT_TRANSITION');

// CE-16: Recalibration atomically invalidates active binding
auth.recalibrateRequirement('conv-1', [{ id: 'R1', dependsOn: [] }, { id: 'R2', dependsOn: ['R1'] }], 'R1');
assert.equal(auth.authorizeAction({
  actionType: 'IMPLEMENTATION_WRITE', conversationId: 'conv-1', sessionId: 'sess-1',
  revision: 1, contractId: 'c-1', targetPath: path.join(ws, 'a.mjs')
}).reason, 'STALE_AUTHORIZATION_REQUIRES_REAUTHORIZATION');

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, p25v12ChecksPassed: 14, counterexamplesClosed: 'CE-08..CE-16', actualVerifiedComplete: false }));
