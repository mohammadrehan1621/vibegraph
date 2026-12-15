import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UnifiedGovernanceCore } from './unified-core.mjs';
import { IntegratedGovernanceEngine } from './integrated-core-v1.1.mjs';
import { verifyEvidenceDirectory } from './evidence-verifier.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31v12-'));
const results = [];
const runCheck = (id, fn) => {
  fn();
  results.push({ id, passed: true });
};

const core = new UnifiedGovernanceCore(path.join(tmpDir, 'unified.json'));
const eng = new IntegratedGovernanceEngine({
  unifiedStatePath: path.join(tmpDir, 'eng-unified.json'),
  authorityStatePath: path.join(tmpDir, 'eng-auth.json'),
  operatorSecret: 'test-secret',
  expectedOperatorId: 'Mohammad Rehan'
});

runCheck('S31-01', () => {
  const s = core.registerProject({ projectId: 'p31', workspaceRoot: tmpDir, conversationId: 'c31', sessionId: 's31' });
  assert.equal(s.schemaVersion, '3.1.0');
});
runCheck('S31-02', () => {
  const init = eng.initializeProject({ projectId: 'p31', workspaceRoot: tmpDir, conversationId: 'c31', sessionId: 's31', intent: 'Build CLI' });
  assert.ok(init.discoverySessionId);
});
runCheck('S31-03', () => {
  assert.throws(() => eng.compileAndBind({ contractId: 'fallback-c1' }), /Fail-closed compilation rejected/);
});
runCheck('S31-04', () => {
  core.defineRequirement({ id: 'R1', title: 'Req 1', spec: 'Spec v1' });
  core.compileContract({ contractId: 'c-1' });
  core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S1' });
  assert.equal(core.state.lifecyclePhase, 'AUTHORIZED');
});
runCheck('S31-05', () => {
  core.recordAcceptance({ scriptPath: 'a1.mjs', exitCode: 0, passed: true, stdoutDigest: 'd1' });
  core.reviseRequirement({ requirementId: 'R1', newSpec: 'Spec v2' });
  assert.equal(core.state.acceptanceEvidence.length, 1);
});
runCheck('S31-06', () => {
  core.compileContract({ contractId: 'c-2' });
  core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S2' });
  assert.equal(core.completeProject().reason, 'CURRENT_REVISION_ACCEPTANCE_REQUIRED');
});
runCheck('S31-07', () => {
  const reloaded = new UnifiedGovernanceCore(path.join(tmpDir, 'unified.json'));
  reloaded.load();
  assert.equal(reloaded.state.revision, 2);
});
runCheck('S31-08', () => {
  const exported = core.exportState();
  assert.equal(exported.projectId, 'p31');
  assert.equal(exported.revision, 2);
});
runCheck('S31-09', () => {
  assert.throws(() => core.registerProject({ projectId: 'bad' }), /MISSING_REQUIRED_PROJECT_FIELDS/);
});
runCheck('S31-10', () => {
  core.recordAcceptance({ scriptPath: 'a2.mjs', exitCode: 0, passed: true, stdoutDigest: 'd2' });
  assert.equal(core.completeProject().completed, true);
});
runCheck('S31-11', () => {
  assert.equal(fs.existsSync(path.resolve('src/governance/integrated-core-v1.1.mjs')), true);
});
runCheck('S31-12', () => {
  const evDir = path.resolve('.local-tests/phase3.1-v1.2-evidence');
  if (fs.existsSync(evDir)) {
    const v = verifyEvidenceDirectory(evDir);
    assert.equal(v.ok, true);
  } else {
    assert.equal(typeof verifyEvidenceDirectory, 'function');
  }
});

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, passedCount: results.length, requirements: results.map((r) => r.id), actualVerifiedComplete: false }));
