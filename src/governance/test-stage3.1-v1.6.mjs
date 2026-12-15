import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntegratedGovernanceEngineV16 } from './integrated-core-v1.6.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31v16-'));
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
console.log('REV1_WEBSITE_OK');
`, 'utf8');

fs.writeFileSync(acceptRev2, `
import fs from 'node:fs';
import assert from 'node:assert/strict';
const css = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'styles.css'))}, 'utf8');
assert.ok(css.includes('prefers-color-scheme: dark'));
console.log('REV2_DARKMODE_OK');
`, 'utf8');

const eng = new IntegratedGovernanceEngineV16({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan'
});

let checks = 0;
const check = (fn) => { fn(); checks += 1; };

// Objective A & B (Rev 1)
eng.initializeProject({ projectId: 'p-16', workspaceRoot: tmpDir, conversationId: 'c-16', sessionId: 's-16', intent: 'Build a static portfolio website' });
eng.core.defineRequirement({ id: 'REQ-1', title: 'Portfolio', spec: 'Static HTML/CSS portfolio' });
const nodes = eng.discoverySession.graph?.nodes || eng.discoverySession.nodes || [];
for (const n of nodes) eng.confirmRequirement({ requirementId: n.id, confirmationMode: 'SCRIPTED_DEMO' });
const bound1 = eng.compileAndBind({ gateBindings: gates });
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });

fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; }', 'utf8');

const ev1 = eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev1 }).acceptanceEvidence.at(-1);
check(() => assert.equal(ev1.passed, true));
check(() => assert.equal(eng.core.completeProject().completed, true));

// Objective B: Rev 2 fails against Rev 1 fixture
const ev2Pre = eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev2 }).acceptanceEvidence.at(-1);
check(() => assert.equal(ev2Pre.passed, false));

// Objective A: Revise discovery & core -> propagate into Rev 2 contract
eng.reviseDiscoveryAndCore({ requirementId: 'REQ-1', newSpec: 'Static HTML/CSS portfolio with prefers-color-scheme: dark' });
const bound2 = eng.compileAndBind({ scope: 'STAGE_3_1_REV2', gateBindings: gates });
check(() => assert.notEqual(bound1.unifiedContractId, bound2.unifiedContractId));
check(() => assert.equal(eng.compiledContracts.length, 2));

eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; } @media (prefers-color-scheme: dark) { body { background: #111; color: #eee; } }', 'utf8');
const ev1Reg = eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev1 }).acceptanceEvidence.at(-1);
const ev2Post = eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev2 }).acceptanceEvidence.at(-1);
check(() => assert.equal(ev1Reg.passed, true));
check(() => assert.equal(ev2Post.passed, true));

// Objective C: Full integrated restoration into fresh instance
const exported = eng.exportIntegratedRecord();
const restored = IntegratedGovernanceEngineV16.restoreIntegratedRecord({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  exportedRecord: exported
});
check(() => assert.ok(restored.discoverySession));
check(() => assert.equal(restored.compiledContracts.length, 2));
check(() => assert.equal(restored.core.completeProject().completed, true));

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, outcome: 'OUTCOME_A', dynamicChecksPassed: checks, actualVerifiedComplete: false }));
