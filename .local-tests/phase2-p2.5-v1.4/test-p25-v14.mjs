import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PersistentGovernanceAuthority } from '../phase2-p2.5-v1.3/persistent-authority-v1.3.mjs';
import { AntigravityRuntimeBridge } from './runtime-integration-v1.4.mjs';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p25v14-'));
const ws = path.join(tmpRoot, 'synthetic-ws');
const stateFile = path.join(tmpRoot, 'authority-state.json');
fs.mkdirSync(ws, { recursive: true });
fs.writeFileSync(path.join(ws, 'acceptance.mjs'), 'process.exit(0);\n', 'utf8');

const now = Date.now();
const auth = new PersistentGovernanceAuthority({
  stateFilePath: stateFile, operatorSecret: 'op-secret', expectedOperatorId: 'rehan', clock: () => now
});
const bridge = new AntigravityRuntimeBridge(auth);

// 1. Register managed conversation before engineering
auth.registerConversation({ conversationId: 'conv-v14', sessionId: 'sess-v14', workspaceRoot: ws, revision: 1, contractId: 'c-v14', ttlMs: 60_000 });

// 2. Authorized benign engineering action
const allowRes = bridge.handleHookEvent({
  eventType: 'PreToolUse', actionType: 'IMPLEMENTATION_WRITE',
  conversationId: 'conv-v14', sessionId: 'sess-v14', revision: 1, contractId: 'c-v14',
  targetPath: path.join(ws, 'app.mjs')
});
assert.equal(allowRes.decision, 'allow');

// 3. Withheld unauthorized action (outside workspace)
const denyRes = bridge.handleHookEvent({
  eventType: 'PreToolUse', actionType: 'IMPLEMENTATION_WRITE',
  conversationId: 'conv-v14', sessionId: 'sess-v14', revision: 1, contractId: 'c-v14',
  targetPath: path.join(tmpRoot, 'outside.mjs')
});
assert.equal(denyRes.decision, 'deny');
assert.equal(denyRes.reason, 'OUTSIDE_WORKSPACE_BOUNDARY');

// 4. Requirement revision invalidates authorization
auth.recalibrateRequirement('conv-v14', [{ id: 'R1', dependsOn: [] }], 'R1');
const staleRes = bridge.handleHookEvent({
  eventType: 'PreToolUse', actionType: 'IMPLEMENTATION_WRITE',
  conversationId: 'conv-v14', sessionId: 'sess-v14', revision: 1, contractId: 'c-v14',
  targetPath: path.join(ws, 'app.mjs')
});
assert.equal(staleRes.decision, 'deny');
assert.equal(staleRes.reason, 'STALE_AUTHORIZATION_REQUIRES_REAUTHORIZATION');

// 5. Persistence across restart
const authRestarted = new PersistentGovernanceAuthority({
  stateFilePath: stateFile, operatorSecret: 'op-secret', expectedOperatorId: 'rehan', clock: () => now + 1000
});
const bridgeRestarted = new AntigravityRuntimeBridge(authRestarted);
assert.equal(bridgeRestarted.handleHookEvent({
  eventType: 'PreToolUse', actionType: 'IMPLEMENTATION_WRITE',
  conversationId: 'conv-v14', sessionId: 'sess-v14', revision: 1, contractId: 'c-v14',
  targetPath: path.join(ws, 'app.mjs')
}).decision, 'deny');

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, p25v14IntegrationChecksPassed: 5, hookEventsLogged: bridge.hookLog.length, actualVerifiedComplete: false }));
