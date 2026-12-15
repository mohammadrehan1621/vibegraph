import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuthoritativeGovernanceEngine } from './authoritative-core.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-t01-t10-'));
const gates = [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
const results = [];
const runTest = (id, fn) => {
  fn();
  results.push({ id, passed: true });
};

const eng = new AuthoritativeGovernanceEngine({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan'
});
eng.initializeProject({ projectId: 'p-cg', workspaceRoot: tmpDir, conversationId: 'c-cg', sessionId: 's-cg', intent: 'Build a static portfolio website' });
eng.core.defineRequirement({ id: 'REQ-1', title: 'Portfolio', spec: 'Build a static portfolio website' });
eng.confirmNode({ nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
const b1 = eng.compileAndBind({ gateBindings: gates });
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });

// T01: No applicable acceptance evidence / undefined conditions -> completion false
runTest('T01', () => {
  assert.equal(eng.core.completeProject().completed, false);
});

// Define Rev 1 mandatory conditions (C1, C2)
eng.core.defineAcceptanceConditions([
  { id: 'C1', requirementId: 'REQ-1' },
  { id: 'C2', requirementId: 'REQ-1' }
]);

// T02: One mandatory acceptance passes while another is missing -> completion false
runTest('T02', () => {
  eng.core.recordAcceptance({ conditionId: 'C1', scriptPath: 's1.mjs', exitCode: 0, passed: true, stdoutDigest: 'd1' });
  const res = eng.core.completeProject();
  assert.equal(res.completed, false);
  assert.deepEqual(res.missingOrFailed, ['C2']);
});

// T03: One mandatory acceptance passes while another fails -> completion false
runTest('T03', () => {
  eng.core.recordAcceptance({ conditionId: 'C2', scriptPath: 's2.mjs', exitCode: 1, passed: false, stdoutDigest: 'd2f' });
  const res = eng.core.completeProject();
  assert.equal(res.completed, false);
  assert.deepEqual(res.missingOrFailed, ['C2']);
});

// T08 & T04: Failed condition corrected and rerun -> completion true; failed record preserved
runTest('T04_T08', () => {
  eng.core.recordAcceptance({ conditionId: 'C2', scriptPath: 's2.mjs', exitCode: 0, passed: true, stdoutDigest: 'd2p' });
  assert.equal(eng.core.completeProject().completed, true);
  assert.equal(eng.core.state.acceptanceEvidence.filter((e) => !e.passed).length, 1);
});

// T05 & T06: Revision invalidates completion & auth; Rev 1 evidence cannot complete Rev 2
runTest('T05_T06', () => {
  eng.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build a static portfolio website with prefers-color-scheme: dark' });
  assert.equal(eng.core.completeProject().completed, false);
  eng.compileAndBind({ scope: 'REV_2', gateBindings: gates });
  eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
  eng.core.defineAcceptanceConditions([{ id: 'C1', requirementId: 'REQ-1' }, { id: 'C2', requirementId: 'REQ-1' }]);
  assert.equal(eng.core.completeProject().completed, false);
});

// T07: Evidence associated with a different contract cannot establish current completion
runTest('T07', () => {
  eng.core.state.acceptanceEvidence.push({ conditionId: 'C1', revision: 2, contractId: 'foreign-contract', scriptPath: 's1.mjs', exitCode: 0, passed: true, stdoutDigest: 'x' });
  assert.equal(eng.core.completeProject().completed, false);
});

// T09: Export and fresh-location restoration preserve completion decision & evidence
runTest('T09', () => {
  eng.core.recordAcceptance({ conditionId: 'C1', scriptPath: 's1.mjs', exitCode: 0, passed: true, stdoutDigest: 'd1r2' });
  eng.core.recordAcceptance({ conditionId: 'C2', scriptPath: 's2.mjs', exitCode: 0, passed: true, stdoutDigest: 'd2r2' });
  assert.equal(eng.core.completeProject().completed, true);
  const exported = eng.exportIntegratedRecord();
  const restored = AuthoritativeGovernanceEngine.restoreIntegratedRecord({
    unifiedStatePath: path.join(tmpDir, 'fresh', 'u2.json'),
    authorityStatePath: path.join(tmpDir, 'fresh', 'a2.json'),
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    exportedRecord: exported
  });
  assert.equal(restored.core.completeProject().completed, true);
});

// T10: Unknown requirement identities rejected without mutating another node
runTest('T10', () => {
  assert.throws(() => eng.confirmNode({ nodeId: 'nonexistent-node' }), /UNKNOWN_DISCOVERY_NODE/);
  assert.throws(() => eng.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'nonexistent-node', newSpec: 'x' }), /UNKNOWN_DISCOVERY_NODE/);
});

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, testsExecuted: results.length, tests: results, actualVerifiedComplete: false }));
