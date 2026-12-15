import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntegratedGovernanceEngineV15 } from './integrated-core-v1.5.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31v15-'));
const gates = [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
const acceptV1 = path.join(tmpDir, 'accept-v1.mjs');
const acceptV2 = path.join(tmpDir, 'accept-v2.mjs');
fs.writeFileSync(acceptV1, 'console.log("REV1_PASS");\n', 'utf8');
fs.writeFileSync(acceptV2, 'console.log("REV2_PASS");\n', 'utf8');

const eng = new IntegratedGovernanceEngineV15({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan'
});

// 1-7. Register -> Define -> Confirm -> Compile Rev 1 -> Bind Rev 1 -> Authorize -> Accept Rev 1
eng.initializeProject({ projectId: 'p-15', workspaceRoot: tmpDir, conversationId: 'c-15', sessionId: 's-15', intent: 'Build a static portfolio website' });
eng.core.defineRequirement({ id: 'REQ-1', title: 'Portfolio', spec: 'Static HTML/CSS' });
const nodes = eng.discoverySession.graph?.nodes || eng.discoverySession.nodes || [];
for (const n of nodes) eng.confirmRequirement({ requirementId: n.id, confirmationMode: 'SCRIPTED_DEMO' });
const bound1 = eng.compileAndBind({ gateBindings: gates });
assert.ok(bound1.unifiedContractId);
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });
eng.executeAndRecordLocalAcceptance({ scriptPath: acceptV1 });
assert.equal(eng.core.completeProject().completed, true);

// 8-14. Revise -> Invalidate -> Recompile Rev 2 -> Re-bind Rev 2 -> Reauthorize -> Accept Rev 2
eng.reviseDiscoveryAndCore({ requirementId: 'REQ-1', newSpec: 'Static HTML/CSS + Dark mode' });
assert.equal(eng.core.state.lifecyclePhase, 'STALE');
const bound2 = eng.compileAndBind({ scope: 'STAGE_3_1_REV2', gateBindings: gates });
assert.ok(bound2.unifiedContractId);
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
eng.executeAndRecordLocalAcceptance({ scriptPath: acceptV2 });

// 15-18. Export & restore into fresh IntegratedGovernanceEngineV15 -> Complete
const exported = eng.exportIntegratedRecord();
assert.equal(exported.unifiedState.acceptanceEvidence.length, 2);
const restored = IntegratedGovernanceEngineV15.restoreIntegratedRecord({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan'
});
assert.equal(restored.core.completeProject().completed, true);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, stage31v15ChecksPassed: 18, actualVerifiedComplete: false }));
