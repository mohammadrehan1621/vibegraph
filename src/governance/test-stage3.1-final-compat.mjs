import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuthoritativeGovernanceEngine } from './authoritative-core.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31final-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });

const gates = [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
const acceptRev1 = path.join(tmpDir, 'accept-rev1.mjs');
const acceptRev2 = path.join(tmpDir, 'accept-rev2.mjs');

fs.writeFileSync(acceptRev1, `
import fs from 'node:fs';
import assert from 'node:assert/strict';
const html = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'index.html'))}, 'utf8');
assert.ok(html.includes('<main>') && html.includes('<h1>Portfolio</h1>'));
`, 'utf8');

fs.writeFileSync(acceptRev2, `
import fs from 'node:fs';
import assert from 'node:assert/strict';
const css = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'styles.css'))}, 'utf8');
assert.ok(css.includes('prefers-color-scheme: dark'));
`, 'utf8');

const eng = new AuthoritativeGovernanceEngine({
  unifiedStatePath: path.join(tmpDir, 'u1.json'),
  authorityStatePath: path.join(tmpDir, 'a1.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan'
});

// Rev 1
eng.initializeProject({ projectId: 'p-final', workspaceRoot: tmpDir, conversationId: 'c-final', sessionId: 's-final', intent: 'Build a static portfolio website' });
eng.core.defineRequirement({ id: 'REQ-1', title: 'Portfolio', spec: 'Build a static portfolio website' });
eng.confirmNode({ nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
eng.compileAndBind({ gateBindings: gates });
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });
eng.core.defineAcceptanceConditions([{ id: 'COND_REV1', requirementId: 'REQ-1' }]);

fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; }', 'utf8');
assert.equal(eng.executeAndRecordLocalAcceptance({ conditionId: 'COND_REV1', scriptPath: acceptRev1 }).acceptanceEvidence.at(-1).passed, true);
assert.equal(eng.core.completeProject().completed, true);

// Rev 2: Revise -> Compile -> Bind -> Reauthorize -> Define Rev 2 conditions (COND_REV1 + COND_REV2)
eng.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build a static portfolio website with prefers-color-scheme: dark' });
eng.compileAndBind({ scope: 'STAGE_3_1_REV2', gateBindings: gates });
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
eng.core.defineAcceptanceConditions([
  { id: 'COND_REV1', requirementId: 'REQ-1' },
  { id: 'COND_REV2', requirementId: 'REQ-1' }
]);

// Rev 1 passes, Rev 2 fails before dark-mode CSS -> completion MUST be false
assert.equal(eng.executeAndRecordLocalAcceptance({ conditionId: 'COND_REV1', scriptPath: acceptRev1 }).acceptanceEvidence.at(-1).passed, true);
assert.equal(eng.executeAndRecordLocalAcceptance({ conditionId: 'COND_REV2', scriptPath: acceptRev2 }).acceptanceEvidence.at(-1).passed, false);
assert.equal(eng.core.completeProject().completed, false);

// Implement dark mode -> rerun -> completion true -> portable restoration
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; } @media (prefers-color-scheme: dark) { body { background: #111; color: #eee; } }', 'utf8');
assert.equal(eng.executeAndRecordLocalAcceptance({ conditionId: 'COND_REV2', scriptPath: acceptRev2 }).acceptanceEvidence.at(-1).passed, true);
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

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, finalCompatChecksPassed: 8, actualVerifiedComplete: false }));
