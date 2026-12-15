import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';
import { invokeMcpGovernanceTool } from './mcp-governance-tools.mjs';
import { createGovernanceUiServer } from './ui-server.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s32-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });
const gates = [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

const acceptRev1 = path.join(tmpDir, 'accept-rev1.mjs');
const acceptRev2 = path.join(tmpDir, 'accept-rev2.mjs');
fs.writeFileSync(acceptRev1, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const h = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'index.html'))}, 'utf8'); assert.ok(h.includes('<main>'));`, 'utf8');
fs.writeFileSync(acceptRev2, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const c = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'styles.css'))}, 'utf8'); assert.ok(c.includes('prefers-color-scheme: dark'));`, 'utf8');

const service = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1, acceptRev2]
});

const server = createGovernanceUiServer(service);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

try {
  // 1-7 via MCP
  invokeMcpGovernanceTool(service, 'vg_gov_init', { projectId: 'p-32', workspaceRoot: tmpDir, conversationId: 'c-32', sessionId: 's-32', intent: 'Build a static portfolio website' });
  invokeMcpGovernanceTool(service, 'vg_gov_define_req', { id: 'REQ-1', title: 'Portfolio', spec: 'Build a static portfolio website' });
  invokeMcpGovernanceTool(service, 'vg_gov_confirm', { nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
  invokeMcpGovernanceTool(service, 'vg_gov_compile_bind', { gateBindings: gates });
  invokeMcpGovernanceTool(service, 'vg_gov_authorize', { operatorId: 'Mohammad Rehan', scope: 'REV_1', mode: 'SCRIPTED_DEMO' });
  invokeMcpGovernanceTool(service, 'vg_gov_define_conditions', { conditions: [{ id: 'COND_REV1', requirementId: 'REQ-1' }] });

  // Cross-interface check: UI sees MCP-created project & contract
  const uiStatus1 = await (await fetch(`${baseUrl}/api/status`)).json();
  assert.equal(uiStatus1.projectId, 'p-32');
  assert.equal(uiStatus1.revision, 1);

  fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
  fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; }', 'utf8');
  invokeMcpGovernanceTool(service, 'vg_gov_run_acceptance', { conditionId: 'COND_REV1', scriptPath: acceptRev1 });
  assert.equal(invokeMcpGovernanceTool(service, 'vg_gov_complete').completed, true);

  // Revise via UI -> MCP sees STALE & revision 2
  const revRes = await (await fetch(`${baseUrl}/api/revise`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build a static portfolio website with prefers-color-scheme: dark' })
  })).json();
  assert.equal(revRes.revision, 2);
  const mcpStatus2 = invokeMcpGovernanceTool(service, 'vg_gov_status');
  assert.equal(mcpStatus2.lifecyclePhase, 'STALE');

  // Recompile, reauthorize, fail Rev 2 before dark mode, pass after dark mode, restore
  invokeMcpGovernanceTool(service, 'vg_gov_compile_bind', { scope: 'REV_2', gateBindings: gates });
  invokeMcpGovernanceTool(service, 'vg_gov_authorize', { operatorId: 'Mohammad Rehan', scope: 'REV_2', mode: 'SCRIPTED_DEMO' });
  invokeMcpGovernanceTool(service, 'vg_gov_define_conditions', { conditions: [{ id: 'COND_REV1', requirementId: 'REQ-1' }, { id: 'COND_REV2', requirementId: 'REQ-1' }] });
  invokeMcpGovernanceTool(service, 'vg_gov_run_acceptance', { conditionId: 'COND_REV1', scriptPath: acceptRev1 });
  invokeMcpGovernanceTool(service, 'vg_gov_run_acceptance', { conditionId: 'COND_REV2', scriptPath: acceptRev2 });
  assert.equal(invokeMcpGovernanceTool(service, 'vg_gov_complete').completed, false);

  fs.writeFileSync(path.join(siteDir, 'styles.css'), '@media (prefers-color-scheme: dark) { body { background: #111; } }', 'utf8');
  invokeMcpGovernanceTool(service, 'vg_gov_run_acceptance', { conditionId: 'COND_REV2', scriptPath: acceptRev2 });
  assert.equal(invokeMcpGovernanceTool(service, 'vg_gov_complete').completed, true);

  const exported = invokeMcpGovernanceTool(service, 'vg_gov_export');
  const restoredStatus = invokeMcpGovernanceTool(service, 'vg_gov_restore', {
    unifiedStatePath: path.join(tmpDir, 'fresh', 'u2.json'),
    authorityStatePath: path.join(tmpDir, 'fresh', 'a2.json'),
    exportedRecord: exported
  });
  assert.equal(restoredStatus.revision, 2);
  assert.equal(restoredStatus.completionDecision.completed, true);
} finally {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(JSON.stringify({ ok: true, stage32CrossInterfaceChecksPassed: 12, actualVerifiedComplete: false }));
