import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntegratedGovernanceEngineV14 } from './integrated-core-v1.4.mjs';
import { UnifiedGovernanceCore } from './unified-core.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31v14-'));
const gates = [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

// 1. Negative: Unsupported CLI intent remains rejected
const engCli = new IntegratedGovernanceEngineV14({
  unifiedStatePath: path.join(tmpDir, 'cli-u.json'),
  authorityStatePath: path.join(tmpDir, 'cli-a.json'),
  operatorSecret: 'sec', expectedOperatorId: 'Mohammad Rehan'
});
engCli.initializeProject({ projectId: 'p-cli', workspaceRoot: tmpDir, conversationId: 'c-cli', sessionId: 's-cli', intent: 'Build a deterministic CLI text normalizer' });
assert.equal(engCli.assessReadiness().classification, 'BLOCKED_CONTRADICTION');

// 2. Negative: Supported website intent with unresolved requirements remains blocked
const engWeb = new IntegratedGovernanceEngineV14({
  unifiedStatePath: path.join(tmpDir, 'web-u.json'),
  authorityStatePath: path.join(tmpDir, 'web-a.json'),
  operatorSecret: 'sec', expectedOperatorId: 'Mohammad Rehan'
});
engWeb.initializeProject({ projectId: 'p-web', workspaceRoot: tmpDir, conversationId: 'c-web', sessionId: 's-web', intent: 'Build a static portfolio website' });
assert.equal(engWeb.assessReadiness().classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');

// 3. Negative: Empty gateBindings rejected
assert.throws(() => engWeb.compileAndBind({ gateBindings: [] }), /INVALID_GATE_BINDINGS/);

// 4. Positive: Confirm requirements -> compileAndBind -> authorize -> accept -> revise -> reauthorize -> reload -> complete
const ready = engWeb.confirmAllRequirements({ confirmationMode: 'SCRIPTED_DEMO' });
assert.equal(ready.classification, 'ENGINEERING_READY');
const bound = engWeb.compileAndBind({ gateBindings: gates });
assert.ok(bound.unifiedContractId);
assert.notEqual(bound.pipeline.actualVerifiedComplete, true);

engWeb.core.defineRequirement({ id: 'REQ-WEB-1', title: 'Portfolio', spec: 'Static HTML/CSS' });
engWeb.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });
engWeb.core.recordAcceptance({ scriptPath: 'accept-v1.mjs', exitCode: 0, passed: true, stdoutDigest: 'd1' });
assert.equal(engWeb.core.completeProject().completed, true);

// Revise -> invalidate -> recompile -> reauthorize -> reload -> complete
engWeb.core.reviseRequirement({ requirementId: 'REQ-WEB-1', newSpec: 'Static HTML/CSS + Dark mode' });
assert.equal(engWeb.core.state.lifecyclePhase, 'STALE');
engWeb.core.compileContract({ contractId: `${bound.unifiedContractId}-rev2` });
engWeb.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
engWeb.core.recordAcceptance({ scriptPath: 'accept-v2.mjs', exitCode: 0, passed: true, stdoutDigest: 'd2' });

const reloaded = new UnifiedGovernanceCore(path.join(tmpDir, 'web-u.json'));
reloaded.load();
assert.equal(reloaded.completeProject().completed, true);
assert.equal(reloaded.exportState().acceptanceEvidence.length, 2);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, outcome: 'OUTCOME_A', stage31v14ChecksPassed: 8, actualVerifiedComplete: false }));
