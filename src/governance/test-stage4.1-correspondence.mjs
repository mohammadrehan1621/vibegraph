/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s41-b-'));
const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  requireSemanticCorrespondence: true,
});

const gates = [{ gateId: 'G1', title: 'Node Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
svc.initializeProject({ projectId: 's41-proj', workspaceRoot: tmpDir, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
svc.defineRequirement({ id: 'REQ-2', title: 'Footer', spec: 'Render <footer>' });
svc.confirmNode({ nodeId: 'req-objective' });
svc.compileAndBind({ gateBindings: gates });
svc.defineAcceptanceConditions([
  { id: 'COND-1', requirementId: 'REQ-1', mandatory: true },
  { id: 'COND-2', requirementId: 'REQ-2', mandatory: true },
]);
const st = svc.getStatus();

// 0. Invalid authoritative reference rejected
assert.throws(() => svc.recordSemanticCorrespondence({
  projectId: st.projectId, revision: st.revision, requirementId: 'REQ-1',
  discoveryNodeId: 'req-objective', contractId: st.contractId, conditionId: 'COND-NONEXISTENT',
  status: 'VALID', humanReviewed: true,
}), /UNRESOLVED_AUTHORITATIVE_REFERENCE/);

// 1. Missing correspondence blocks semantically governed completion even without caller flag
assert.equal(svc.getSemanticCorrespondenceStatus().reason, 'NO_CORRESPONDENCE_RECORDS');
assert.equal(svc.completeProject().reason, 'SEMANTIC_CORRESPONDENCE_UNQUALIFIED');

// 2. Ambiguous correspondence rejected
svc.recordSemanticCorrespondence({
  projectId: st.projectId, revision: st.revision, requirementId: 'REQ-1',
  discoveryNodeId: 'req-objective', contractId: st.contractId, conditionId: 'COND-1',
  status: 'AMBIGUOUS', humanReviewed: false,
});
assert.equal(svc.getSemanticCorrespondenceStatus().reason, 'CORRESPONDENCE_AMBIGUOUS');

// 3. Partial coverage (REQ-1 only) rejected with INCOMPLETE_REQUIREMENT_COVERAGE, then full coverage (REQ-1 + REQ-2) passes
svc.semanticCorrespondences = [];
svc.recordSemanticCorrespondence({
  projectId: st.projectId, revision: st.revision, requirementId: 'REQ-1',
  discoveryNodeId: 'req-objective', contractId: st.contractId, conditionId: 'COND-1',
  status: 'VALID', humanReviewed: true,
  review: { reviewerId: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Hero requirement mapped' },
});
const partialCov = svc.getSemanticCorrespondenceStatus();
assert.equal(partialCov.ok, false);
assert.equal(partialCov.reason, 'INCOMPLETE_REQUIREMENT_COVERAGE');
assert.deepEqual(partialCov.missingRequirements, ['REQ-2']);

svc.recordSemanticCorrespondence({
  projectId: st.projectId, revision: st.revision, requirementId: 'REQ-2',
  discoveryNodeId: 'req-objective', contractId: st.contractId, conditionId: 'COND-2',
  status: 'VALID', humanReviewed: true,
  review: { reviewerId: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Footer requirement mapped' },
});
const okStatus = svc.getSemanticCorrespondenceStatus();
assert.equal(okStatus.ok, true);
assert.equal(okStatus.validCount, 2);

// 4. Revision invalidates prior correspondence to STALE
svc.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with dark-mode' });
const afterRev = svc.getSemanticCorrespondenceStatus();
assert.equal(afterRev.ok, false);
assert.equal(afterRev.staleCount, 2);

console.log(JSON.stringify({ ok: true, milestone: '4.1-B', validCount: okStatus.validCount, staleAfterRevise: afterRev.staleCount }, null, 2));
