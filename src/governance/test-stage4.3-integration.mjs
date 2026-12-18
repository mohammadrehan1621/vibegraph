/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const TEST_KEY = 'test-only-state-auth-key-not-for-production';
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s43-c-'));
const okScript = path.join(d, 'ok.mjs');
fs.writeFileSync(okScript, 'console.log("S43_C_OK");', 'utf8');
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

// 1. Missing key blocks completion when requireAuthenticatedState is true
const svcNoKey = new OperationalGovernanceService({
  unifiedStatePath: path.join(d, 'u0.json'),
  authorityStatePath: path.join(d, 'a0.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  requireAuthenticatedState: true,
});
svcNoKey.initializeProject({ projectId: 's43-c', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
assert.equal(svcNoKey.completeProject().reason, 'MISSING_STATE_AUTH_KEY');

// 2. Authenticated service exports, tampers rejected without mutating state, valid restore succeeds
const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(d, 'u1.json'),
  authorityStatePath: path.join(d, 'a1.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [okScript],
  stateAuthKey: TEST_KEY,
  requireAuthenticatedState: true,
  requireVerificationCoverage: true,
});
svc.initializeProject({ projectId: 's43-c', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
svc.confirmNode({ nodeId: 'req-objective' });
svc.compileAndBind({ gateBindings: gates });
svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S43_C', mode: 'SCRIPTED_DEMO' });
svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
svc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);

// Valid auth does not bypass incomplete coverage
svc.exportAuthenticatedRecord();
assert.equal(svc.completeProject().reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');

svc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'UNIT' });
svc.exportAuthenticatedRecord();
assert.equal(svc.completeProject().completed, true);

const env = svc.exportAuthenticatedRecord();
const svc2 = new OperationalGovernanceService({
  unifiedStatePath: path.join(d, 'u2.json'),
  authorityStatePath: path.join(d, 'a2.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  stateAuthKey: TEST_KEY,
  requireAuthenticatedState: true,
});

// Tampered envelope rejected
assert.throws(() => svc2.restoreAuthenticatedRecord({
  unifiedStatePath: path.join(d, 'u2.json'),
  authorityStatePath: path.join(d, 'a2.json'),
  envelope: { ...env, revision: 99 },
}), /AUTHENTICATED_RESTORE_REJECTED:AUTHENTICATED_STATE_INVALID/);
assert.equal(svc2.getStatus().initialized, false);

// Valid authenticated restore succeeds
svc2.restoreAuthenticatedRecord({
  unifiedStatePath: path.join(d, 'u2.json'),
  authorityStatePath: path.join(d, 'a2.json'),
  envelope: env,
});
assert.equal(svc2.getStatus().projectId, 's43-c');
assert.equal(svc2.getStatus().revision, 1);

console.log(JSON.stringify({ ok: true, milestone: '4.3-C', scenariosPassed: 5 }, null, 2));
