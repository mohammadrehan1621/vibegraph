/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s41-lc-'));
const uPath = path.join(d, 'u1.json');
const aPath = path.join(d, 'a1.json');

const s1 = new OperationalGovernanceService({
  unifiedStatePath: uPath,
  authorityStatePath: aPath,
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  requireSemanticCorrespondence: true,
});
s1.initializeProject({ projectId: 'lc-stable', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
s1.defineRequirement({ id: 'R1', title: 'Hero', spec: 'Render <main>' });
s1.confirmNode({ nodeId: 'req-objective' });
s1.compileAndBind({ gateBindings: [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }] });
s1.defineAcceptanceConditions([{ id: 'C1', requirementId: 'R1', mandatory: true }]);
const st = s1.getStatus();
s1.recordSemanticCorrespondence({
  projectId: st.projectId, revision: st.revision, requirementId: 'R1',
  discoveryNodeId: 'req-objective', contractId: st.contractId, conditionId: 'C1',
  status: 'VALID', humanReviewed: true,
});
const exported = s1.exportIntegratedRecord();

// 1. Restore into fresh service instance
const u2 = path.join(d, 'u2.json');
const a2 = path.join(d, 'a2.json');
const s2 = new OperationalGovernanceService({
  unifiedStatePath: u2,
  authorityStatePath: a2,
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
});
s2.restoreIntegratedRecord({ unifiedStatePath: u2, authorityStatePath: a2, exportedRecord: exported });
assert.equal(s2.semanticPolicy.requireSemanticCorrespondence, true);
assert.equal(s2.getStatus().revision, st.revision);
assert.equal(s2.getSemanticCorrespondenceStatus().ok, true);

// 2. Stale correspondence preservation across revision
s2.reviseRequirement({ unifiedReqId: 'R1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with dark-mode' });
assert.equal(s2.getSemanticCorrespondenceStatus().ok, false);
assert.equal(s2.completeProject().reason, 'SEMANTIC_CORRESPONDENCE_UNQUALIFIED');

// 3. Separate child-process restart check reading persisted unifiedStatePath
const childOut = execFileSync('node', [
  '-e',
  `import fs from 'node:fs'; const u = JSON.parse(fs.readFileSync(${JSON.stringify(u2)}, 'utf8')); console.log(JSON.stringify({ projectId: u.projectId, revision: u.revision }));`,
], { encoding: 'utf8' });
const parsedChild = JSON.parse(childOut.trim());
assert.equal(parsedChild.projectId, 'lc-stable');

console.log(JSON.stringify({
  ok: true,
  policyPreserved: true,
  revisionPreserved: st.revision,
  correspondenceOkBeforeRevise: true,
  staleBlockedAfterRevise: true,
  childProcessPersistedUnifiedState: parsedChild,
}, null, 2));
