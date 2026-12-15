import assert from 'node:assert/strict';
import path from 'node:path';
import { registerManagedConversation, validateManagedBinding, authorizeAction } from './managed-session.mjs';
import { checkIntentTransition, createOperatorConfirmation, verifyOperatorConfirmation } from './domain-and-confirmation.mjs';
import { recalibrateDependencies, evaluateRuntimeHook } from './recalibration-and-hooks.mjs';

const ws = path.resolve('.local-tests/phase2-p2.5');
const now = Date.now();
const binding = registerManagedConversation({
  conversationId: 'conv-p25-1',
  sessionId: 'sess-p25-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  ttlMs: 60_000,
  nowMs: now
});

// 1. Prospective authorization allows implementation write without circular completion evidence
const allowWrite = authorizeAction(binding, {
  actionType: 'IMPLEMENTATION_WRITE',
  targetPath: path.join(ws, 'src/app.mjs'),
  conversationId: 'conv-p25-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  nowMs: now + 1000
});
assert.equal(allowWrite.allowed, true);

// 2. Final completion blocked until acceptanceVerified === true
const blockComplete = authorizeAction(binding, {
  actionType: 'FINAL_COMPLETION',
  conversationId: 'conv-p25-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  nowMs: now + 1000
});
assert.equal(blockComplete.allowed, false);
assert.equal(blockComplete.reason, 'ACCEPTANCE_EVIDENCE_REQUIRED_FOR_COMPLETION');

// 3. Expired, stale, mismatched workspace, and contract mismatch rejected
assert.equal(validateManagedBinding(binding, { conversationId: 'conv-p25-1', nowMs: now + 70_000 }).reason, 'EXPIRED_MANAGED_BINDING');
assert.equal(validateManagedBinding(binding, { conversationId: 'conv-p25-1', revision: 2, nowMs: now + 1000 }).reason, 'STALE_REVISION');
assert.equal(validateManagedBinding(binding, { conversationId: 'conv-p25-1', workspaceRoot: path.resolve('..'), nowMs: now + 1000 }).reason, 'WORKSPACE_MISMATCH');
assert.equal(validateManagedBinding(binding, { conversationId: 'conv-p25-1', contractId: 'foreign', nowMs: now + 1000 }).reason, 'CONTRACT_MISMATCH');

// 4. Frozen acceptance modification & prohibited commands blocked
assert.equal(authorizeAction(binding, {
  actionType: 'IMPLEMENTATION_WRITE',
  targetPath: path.join(ws, 'frozen-acceptance/test.mjs'),
  conversationId: 'conv-p25-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  nowMs: now + 1000
}).reason, 'FROZEN_ACCEPTANCE_MODIFICATION_PROHIBITED');

assert.equal(authorizeAction(binding, {
  actionType: 'COMMAND_EXECUTION',
  command: 'git push origin master',
  conversationId: 'conv-p25-1',
  workspaceRoot: ws,
  revision: 1,
  contractId: 'contract-1',
  nowMs: now + 1000
}).reason, 'PROHIBITED_COMMAND');

// 5. Unsupported-domain substitution blocked without operator authorization
const domBlock = checkIntentTransition({
  originalIntent: 'Analyze protein folding',
  proposedIntent: 'Build a marketing website',
  originalDomain: 'SCIENTIFIC_COMPUTE',
  proposedDomain: 'WEBSITE_ENGINEERING',
  operatorAuthorized: false
});
assert.equal(domBlock.allowed, false);
assert.equal(domBlock.reason, 'UNAUTHORIZED_DOMAIN_SUBSTITUTION');

// 6. Genuine operator confirmation vs SCRIPTED_DEMO / agent self-confirmation
const demoConf = createOperatorConfirmation({
  mode: 'SCRIPTED_DEMO',
  operatorId: 'rehan',
  requirementId: 'REQ-1',
  revision: 1,
  scope: 'STAGE_1',
  evidenceDigest: 'abc',
  contractId: 'contract-1'
});
assert.equal(verifyOperatorConfirmation(demoConf, { requirementId: 'REQ-1', revision: 1, contractId: 'contract-1', allowScriptedDemo: false }).reason, 'SCRIPTED_DEMO_REJECTED_FOR_MANAGED_SESSION');

const agentConf = createOperatorConfirmation({
  mode: 'OPERATOR_ATTESTED',
  operatorId: 'agent',
  requirementId: 'REQ-1',
  revision: 1,
  scope: 'STAGE_1',
  evidenceDigest: 'abc',
  contractId: 'contract-1'
});
assert.equal(verifyOperatorConfirmation(agentConf, { requirementId: 'REQ-1', revision: 1, contractId: 'contract-1' }).reason, 'AGENT_SELF_CONFIRMATION_PROHIBITED');

const opConf = createOperatorConfirmation({
  mode: 'OPERATOR_ATTESTED',
  operatorId: 'rehan',
  requirementId: 'REQ-1',
  revision: 1,
  scope: 'STAGE_1',
  evidenceDigest: 'abc',
  contractId: 'contract-1'
});
assert.equal(verifyOperatorConfirmation(opConf, { requirementId: 'REQ-1', revision: 1, contractId: 'contract-1' }).ok, true);

// 7. Multi-requirement transitive recalibration
const rec = recalibrateDependencies([
  { id: 'R1', status: 'CONFIRMED', dependsOn: [] },
  { id: 'R2', status: 'CONFIRMED', dependsOn: ['R1'] },
  { id: 'R3', status: 'CONFIRMED', dependsOn: ['R2'] },
  { id: 'R4', status: 'CONFIRMED', dependsOn: [] }
], 'R1');
assert.deepEqual(rec.invalidatedIds, ['R2', 'R3']);
assert.equal(rec.nodes.find((n) => n.id === 'R4').status, 'CONFIRMED');

// 8. Fail-closed runtime hook evaluation
assert.equal(evaluateRuntimeHook(null, null).decision, 'deny');
assert.equal(evaluateRuntimeHook({ actionType: 'IMPLEMENTATION_WRITE', targetPath: path.join(ws, 'a.mjs'), conversationId: 'conv-p25-1', workspaceRoot: ws, revision: 1, contractId: 'contract-1' }, binding).decision, 'allow');

console.log(JSON.stringify({ ok: true, p25ChecksPassed: 14, actualVerifiedComplete: false }));
