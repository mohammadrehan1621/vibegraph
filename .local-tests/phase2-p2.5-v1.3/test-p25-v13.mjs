import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PersistentGovernanceAuthority, isPathInsideRoot } from './persistent-authority-v1.3.mjs';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p25v13-'));
const ws = path.join(tmpRoot, 'ws');
const stateFile = path.join(tmpRoot, 'authority-state.json');
fs.mkdirSync(ws, { recursive: true });
fs.writeFileSync(path.join(ws, 'pass.mjs'), 'process.exit(0);\n', 'utf8');

const now = 1_700_000_000_000;
const auth = new PersistentGovernanceAuthority({
  stateFilePath: stateFile, operatorSecret: 'op-secret', expectedOperatorId: 'rehan', clock: () => now
});

// 1. Invalid NaN expiry rejected
assert.throws(() => auth.registerConversation({
  conversationId: 'c-nan', sessionId: 's-1', workspaceRoot: ws, revision: 1, contractId: 'k-1', ttlMs: Number.NaN
}), /INVALID_TTL/);

auth.registerConversation({ conversationId: 'c-1', sessionId: 's-1', workspaceRoot: ws, revision: 1, contractId: 'k-1', ttlMs: 60_000 });

// 2. Re-registering existing binding rejected
assert.throws(() => auth.registerConversation({
  conversationId: 'c-1', sessionId: 's-1', workspaceRoot: ws, revision: 1, contractId: 'k-1', ttlMs: 60_000
}), /BINDING_ALREADY_EXISTS_USE_REAUTHORIZE/);

// 3. Nonexistent script rejected
assert.equal(auth.authorizeAction({
  actionType: 'COMMAND_EXECUTION', conversationId: 'c-1', sessionId: 's-1', revision: 1, contractId: 'k-1',
  commandSpec: { executable: 'node', operation: 'NODE_TEST', scriptPath: path.join(ws, 'missing.mjs'), cwd: ws }
}).reason, 'UNAPPROVED_OR_MISSING_SCRIPT');

// 4. Unverified intent-transition approval rejected
assert.equal(auth.checkIntentTransition({
  originalIntent: 'A', proposedIntent: 'B', originalDomain: 'SCI', proposedDomain: 'WEB', revision: 1,
  approval: { originalDomain: 'SCI', proposedDomain: 'WEB', revision: 1, hmac: 'forged' }
}).reason, 'INVALID_TRANSITION_APPROVAL_HMAC');

// 5. Real acceptance execution required for FINAL_COMPLETION
assert.equal(auth.authorizeAction({
  actionType: 'FINAL_COMPLETION', conversationId: 'c-1', sessionId: 's-1', revision: 1, contractId: 'k-1'
}).reason, 'TRUSTED_ACCEPTANCE_EVIDENCE_REQUIRED');
auth.executeAndRecordAcceptance({ conversationId: 'c-1', scriptPath: path.join(ws, 'pass.mjs') });
assert.equal(auth.authorizeAction({
  actionType: 'FINAL_COMPLETION', conversationId: 'c-1', sessionId: 's-1', revision: 1, contractId: 'k-1'
}).allowed, true);

// 6. Operator confirmation replay rejected across authority restart
const expiresAtMs = now + 30_000;
const payload = JSON.stringify({
  mode: 'OPERATOR_ATTESTED', operatorId: 'rehan', sessionId: 's-1', requirementId: 'R1',
  revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'k-1', nonce: 'n-restart', expiresAtMs
});
const hmac = crypto.createHmac('sha256', 'op-secret').update(payload).digest('hex');
const conf = { mode: 'OPERATOR_ATTESTED', operatorId: 'rehan', sessionId: 's-1', requirementId: 'R1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'k-1', nonce: 'n-restart', expiresAtMs, hmac };
const expected = { sessionId: 's-1', requirementId: 'R1', revision: 1, scope: 'STAGE_1', evidenceDigest: 'ev-1', contractId: 'k-1' };
assert.equal(auth.verifyOperatorConfirmation(conf, expected).ok, true);

const authRestarted = new PersistentGovernanceAuthority({
  stateFilePath: stateFile, operatorSecret: 'op-secret', expectedOperatorId: 'rehan', clock: () => now + 1000
});
assert.equal(authRestarted.verifyOperatorConfirmation(conf, expected).reason, 'REPLAYED_OR_MISSING_NONCE');

// 7. Recalibration persists across restart
authRestarted.recalibrateRequirement('c-1', [{ id: 'R1', dependsOn: [] }], 'R1');
assert.equal(authRestarted.authorizeAction({
  actionType: 'IMPLEMENTATION_WRITE', conversationId: 'c-1', sessionId: 's-1', revision: 1, contractId: 'k-1', targetPath: path.join(ws, 'a.mjs')
}).reason, 'STALE_AUTHORIZATION_REQUIRES_REAUTHORIZATION');

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, p25v13ChecksPassed: 10, actualVerifiedComplete: false }));
