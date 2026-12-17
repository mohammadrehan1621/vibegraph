/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s42-c-'));
const okScript = path.join(d, 'ok.mjs');
fs.writeFileSync(okScript, 'console.log("COV_OK");', 'utf8');
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(d, 'u1.json'),
  authorityStatePath: path.join(d, 'a1.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [okScript],
  requireVerificationCoverage: true,
});

svc.initializeProject({ projectId: 's42-c', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
svc.confirmNode({ nodeId: 'req-objective' });
svc.compileAndBind({ gateBindings: gates });
svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S42_C', mode: 'SCRIPTED_DEMO' });
svc.defineAcceptanceConditions([
  { id: 'UNIT', requirementId: 'REQ-1', mandatory: true },
  { id: 'INTEGRATION', requirementId: 'REQ-1', mandatory: true },
]);

// 1. Undefined obligations block completion
assert.equal(svc.completeProject().reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');

// 2. Define obligations; passing UNIT alone leaves INTEGRATION uncovered
svc.defineVerificationObligations([
  { requirementId: 'REQ-1', category: 'UNIT' },
  { requirementId: 'REQ-1', category: 'INTEGRATION' },
]);
svc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'UNIT' });
const partial = svc.completeProject();
assert.equal(partial.completed, false);
assert.equal(partial.reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');

// 3. Complete INTEGRATION -> completion permitted
svc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'INTEGRATION' });
assert.equal(svc.completeProject().completed, true);

// 4. Export & restore preserves coveragePolicy and verificationObligations
const exported = svc.exportIntegratedRecord();
const svc2 = new OperationalGovernanceService({
  unifiedStatePath: path.join(d, 'u2.json'),
  authorityStatePath: path.join(d, 'a2.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
});
svc2.restoreIntegratedRecord({ unifiedStatePath: path.join(d, 'u2.json'), authorityStatePath: path.join(d, 'a2.json'), exportedRecord: exported });
assert.equal(svc2.coveragePolicy.requireVerificationCoverage, true);
assert.equal(svc2.getVerificationCoverageStatus().ok, true);

// 5. Revision invalidates coverage
svc2.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with dark-mode' });
assert.equal(svc2.getVerificationCoverageStatus().ok, false);
assert.equal(svc2.completeProject().reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');

// 6. Active requirement omitted from obligations -> INCOMPLETE_MANDATORY_DECLARATION
svc2.defineRequirement({ id: 'REQ-OMITTED', title: 'Omitted', spec: 'Uncovered req' });
assert.equal(svc2.getVerificationCoverageStatus().reason, 'INCOMPLETE_MANDATORY_DECLARATION');

console.log(JSON.stringify({ ok: true, milestone: '4.2-C', scenariosPassed: 6 }, null, 2));
