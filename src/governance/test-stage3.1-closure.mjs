import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuthoritativeGovernanceEngine } from './authoritative-core.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31clos-'));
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

eng.initializeProject({ projectId: 'p-clos', workspaceRoot: tmpDir, conversationId: 'c-clos', sessionId: 's-clos', intent: 'Build a static portfolio website' });
eng.core.defineRequirement({ id: 'REQ-1', title: 'Portfolio', spec: 'Build a static portfolio website' });
eng.confirmNode({ nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
const b1 = eng.compileAndBind({ gateBindings: gates });
eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });

fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; }', 'utf8');
assert.equal(eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev1 }).acceptanceEvidence.at(-1).passed, true);
assert.equal(eng.core.completeProject().completed, true);

// AC-05: Rev 2 fails against Rev 1 fixture
assert.equal(eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev2 }).acceptanceEvidence.at(-1).passed, false);

// AC-01 & AC-02: Revise node.value -> Rev 2 compiled contract payload contains dark-mode requirement
const darkSpec = 'Build a static portfolio website with prefers-color-scheme: dark';
eng.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: darkSpec });
const b2 = eng.compileAndBind({ scope: 'STAGE_3_1_REV2', gateBindings: gates });
assert.notEqual(b1.unifiedContractId, b2.unifiedContractId);
assert.equal(JSON.stringify(eng.compiledContracts[1].payload).includes('prefers-color-scheme: dark'), true);

eng.core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; } @media (prefers-color-scheme: dark) { body { background: #111; color: #eee; } }', 'utf8');
assert.equal(eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev1 }).acceptanceEvidence.at(-1).passed, true);
assert.equal(eng.executeAndRecordLocalAcceptance({ scriptPath: acceptRev2 }).acceptanceEvidence.at(-1).passed, true);

// AC-06: Portable restoration into brand-new nonexistent paths
const exported = eng.exportIntegratedRecord();
const newUnified = path.join(tmpDir, 'fresh-dir', 'u2.json');
const newAuth = path.join(tmpDir, 'fresh-dir', 'a2.json');
const restored = AuthoritativeGovernanceEngine.restoreIntegratedRecord({
  unifiedStatePath: newUnified,
  authorityStatePath: newAuth,
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  exportedRecord: exported
});
assert.equal(fs.existsSync(newUnified), true);
assert.equal(restored.compiledContracts.length, 2);
assert.equal(restored.core.completeProject().completed, true);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, acVerified: ['AC-01','AC-02','AC-03','AC-05','AC-06'], actualVerifiedComplete: false }));
