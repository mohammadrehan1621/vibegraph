import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LifecycleGovernanceAuthority } from './lifecycle-v1.5.mjs';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p25v15-'));
const ws = path.join(tmpRoot, 'ws');
const stateFile = path.join(tmpRoot, 'authority-state.json');
fs.mkdirSync(ws, { recursive: true });
fs.writeFileSync(path.join(ws, 'accept-v1.mjs'), 'process.exit(0);\n', 'utf8');
fs.writeFileSync(path.join(ws, 'accept-v2.mjs'), 'process.exit(0);\n', 'utf8');

const now = Date.now();
const secret = 'op-secret';
const auth = new LifecycleGovernanceAuthority({
  stateFilePath: stateFile, operatorSecret: secret, expectedOperatorId: 'rehan', clock: () => now
});

// 1-4. Registration -> Contract -> Implementation -> Acceptance v1
auth.registerConversation({ conversationId: 'c-15', sessionId: 's-15', workspaceRoot: ws, revision: 1, contractId: 'contract-v1', ttlMs: 60_000 });
assert.equal(auth.authorizeAction({ actionType: 'IMPLEMENTATION_WRITE', conversationId: 'c-15', sessionId: 's-15', revision: 1, contractId: 'contract-v1', targetPath: path.join(ws, 'app.mjs') }).allowed, true);
auth.executeAndRecordAcceptance({ conversationId: 'c-15', scriptPath: path.join(ws, 'accept-v1.mjs') });
assert.equal(auth.authorizeAction({ actionType: 'FINAL_COMPLETION', conversationId: 'c-15', sessionId: 's-15', revision: 1, contractId: 'contract-v1' }).allowed, true);

// 5-6. Revision -> Stale Invalidation
auth.recalibrateRequirement('c-15', [{ id: 'R1', dependsOn: [] }], 'R1');
assert.equal(auth.authorizeAction({ actionType: 'IMPLEMENTATION_WRITE', conversationId: 'c-15', sessionId: 's-15', revision: 1, contractId: 'contract-v1', targetPath: path.join(ws, 'app.mjs') }).reason, 'STALE_AUTHORIZATION_REQUIRES_REAUTHORIZATION');

// 7-9. Recompiled Contract -> Fresh Reauthorization -> Revised Implementation -> Final Acceptance v2
const expiresAtMs = now + 30_000;
const payload = JSON.stringify({
  mode: 'OPERATOR_ATTESTED', operatorId: 'rehan', sessionId: 's-15', requirementId: 'R1',
  revision: 2, scope: 'REAUTHORIZE', evidenceDigest: 'ev-v2', contractId: 'contract-v2', nonce: 'n-reauth-1', expiresAtMs
});
const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
const conf = { mode: 'OPERATOR_ATTESTED', operatorId: 'rehan', sessionId: 's-15', requirementId: 'R1', revision: 2, scope: 'REAUTHORIZE', evidenceDigest: 'ev-v2', contractId: 'contract-v2', nonce: 'n-reauth-1', expiresAtMs, hmac };
const expected = { sessionId: 's-15', requirementId: 'R1', revision: 2, scope: 'REAUTHORIZE', evidenceDigest: 'ev-v2', contractId: 'contract-v2' };

auth.reauthorizeConversation({ conversationId: 'c-15', newContractId: 'contract-v2', confirmation: conf, expected });
assert.equal(auth.authorizeAction({ actionType: 'IMPLEMENTATION_WRITE', conversationId: 'c-15', sessionId: 's-15', revision: 2, contractId: 'contract-v2', targetPath: path.join(ws, 'app.mjs') }).allowed, true);
auth.executeAndRecordAcceptance({ conversationId: 'c-15', scriptPath: path.join(ws, 'accept-v2.mjs') });
assert.equal(auth.authorizeAction({ actionType: 'FINAL_COMPLETION', conversationId: 'c-15', sessionId: 's-15', revision: 2, contractId: 'contract-v2' }).allowed, true);

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, p25v15LifecycleChecksPassed: 6, actualVerifiedComplete: false }));
