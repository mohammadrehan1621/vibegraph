import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import { OperationalGovernanceService } from '../src/governance/operational-service.mjs';
import { createGovernanceUiServer } from '../src/governance/ui-server.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-auth-owner-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; }', 'utf8');

const acceptRev1 = path.join(tmpDir, 'accept-rev1.mjs');
const acceptRev2 = path.join(tmpDir, 'accept-rev2.mjs');
fs.writeFileSync(acceptRev1, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const h = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'index.html'))}, 'utf8'); assert.ok(h.includes('<main>'));`, 'utf8');
fs.writeFileSync(acceptRev2, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const c = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'styles.css'))}, 'utf8'); assert.ok(c.includes('prefers-color-scheme: dark'));`, 'utf8');

const unifiedPath = path.join(tmpDir, 'unified-state.json');
const authorityPath = path.join(tmpDir, 'authority-state.json');

// ONE authoritative OperationalGovernanceService instance
const authoritativeService = new OperationalGovernanceService({
  unifiedStatePath: unifiedPath,
  authorityStatePath: authorityPath,
  operatorSecret: 'vibegraph-stage3.2-local-secret',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1, acceptRev2],
});

const apiServer = createGovernanceUiServer(authoritativeService);
await new Promise((r) => apiServer.listen(0, '127.0.0.1', r));
const apiPort = apiServer.address().port;

const distDir = path.resolve('dist');
const mimeTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const staticServer = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(distDir, 'index.html');
  res.writeHead(200, { 'Content-Type': mimeTypes[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((r) => staticServer.listen(0, '127.0.0.1', r));
const staticPort = staticServer.address().port;

// Connect MCP client to mcp-server pointing to the SAME authoritative HTTP service
const transport = new StdioClientTransport({
  command: 'node',
  args: [path.resolve('mcp-server/dist/index.js')],
  env: {
    ...process.env,
    VIBEGRAPH_GOV_API_URL: `http://127.0.0.1:${apiPort}`,
  },
});
const mcp = new Client({ name: 'vibegraph-auth-owner-test', version: '1.3.0' });
await mcp.connect(transport);

// 1. Initialize project through MCP
const initRes = JSON.parse((await mcp.callTool({
  name: 'vg_gov_init',
  arguments: { projectId: 'portfolio-site', workspacePath: siteDir, initialIntent: 'Build deterministic portfolio website' },
})).content[0].text);
assert.equal(initRes.state.projectId, 'portfolio-site');

// 2. Observe the SAME project graphically without any export/restore
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${staticPort}/?page=governance&apiBase=http://127.0.0.1:${apiPort}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"portfolio-site"'));

// 3. Define, confirm, compile, authorize, accept rev1, complete via MCP
await mcp.callTool({ name: 'vg_gov_define_req', arguments: { id: 'REQ-HERO-1', title: 'Portfolio Hero', description: 'Render <main>' } });
await mcp.callTool({ name: 'vg_gov_confirm', arguments: { nodeId: 'req-objective' } });
await mcp.callTool({
  name: 'vg_gov_compile_bind',
  arguments: { gateBindings: [{ gateId: 'G1', title: 'Node Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }] },
});
await mcp.callTool({ name: 'vg_gov_authorize', arguments: { operatorId: 'Mohammad Rehan', scope: 'STAGE_3_2_OPERATIONAL', mode: 'SCRIPTED_DEMO' } });
await mcp.callTool({ name: 'vg_gov_define_conditions', arguments: { conditions: [{ id: 'COND-HTML', requirementId: 'REQ-HERO-1', mandatory: true }] } });
const rev1Acc = await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev1, conditionId: 'COND-HTML' } });
assert.ok(!rev1Acc.isError);
const initComplete = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(initComplete.completed, true, 'Initial completion must return completed: true');

// 4. Revise requirement graphically in Playwright
await page.getByTestId('gov-revise-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"revision": 2'));
await page.screenshot({ path: path.resolve('.local-tests/stage3.2-authoritative-shared-state.png'), fullPage: true });

// 5. Observe revised state through ordinary MCP inspection (NO export/restore!)
const mcpStatusAfterUiRevise = JSON.parse((await mcp.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
assert.equal(mcpStatusAfterUiRevise.revision, 2);

// 6. Rejected unknown-requirement revision leaves complete status & state unchanged
const beforeBadRev = JSON.parse((await mcp.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
const badRev = await mcp.callTool({ name: 'vg_gov_revise', arguments: { unifiedReqId: 'REQ-UNKNOWN', discoveryNodeId: 'req-objective', newSpec: 'bad' } });
assert.ok(badRev.isError || badRev.content[0].text.includes('UNKNOWN_REQUIREMENT'));
const afterBadRev = JSON.parse((await mcp.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
assert.deepEqual(afterBadRev, beforeBadRev, 'Rejected revision must leave complete status unchanged');

// 7. Confirm revised discovery node, then compile, bind, authorize, and define distinct COND-HTML + COND-DARK conditions
const rev2Confirm = await mcp.callTool({ name: 'vg_gov_confirm', arguments: { nodeId: 'req-objective' } });
assert.ok(!rev2Confirm.isError, `Rev2 confirm failed: ${rev2Confirm.content[0].text}`);
const rev2Compile = await mcp.callTool({
  name: 'vg_gov_compile_bind',
  arguments: { gateBindings: [{ gateId: 'G1', title: 'Node Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }] },
});
assert.ok(!rev2Compile.isError, `Rev2 compile_bind failed: ${rev2Compile.content[0].text}`);
const rev2Auth = await mcp.callTool({ name: 'vg_gov_authorize', arguments: { operatorId: 'Mohammad Rehan', scope: 'STAGE_3_2_REV2', mode: 'SCRIPTED_DEMO' } });
assert.ok(!rev2Auth.isError, `Rev2 authorize failed: ${rev2Auth.content[0].text}`);
const rev2Conds = await mcp.callTool({
  name: 'vg_gov_define_conditions',
  arguments: {
    conditions: [
      { id: 'COND-HTML', requirementId: 'REQ-HERO-1', mandatory: true },
      { id: 'COND-DARK', requirementId: 'REQ-HERO-1', mandatory: true },
    ],
  },
});
assert.ok(!rev2Conds.isError, `Rev2 define_conditions failed: ${rev2Conds.content[0].text}`);

const rev1Regress = await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev1, conditionId: 'COND-HTML' } });
assert.ok(!rev1Regress.isError);

// Failing dark-mode acceptance blocks completion
const failDark = await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev2, conditionId: 'COND-DARK' } });
assert.ok(failDark.isError || failDark.content[0].text.includes('false') || failDark.content[0].text.includes('ERR_ASSERTION'));
const blockedComplete = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(Boolean(blockedComplete.completed ?? blockedComplete.ok), false, 'Failed mandatory acceptance must block completion');

// Fix CSS and rerun COND-DARK -> completion permitted
fs.writeFileSync(path.join(siteDir, 'styles.css'), '@media (prefers-color-scheme: dark) { body { color: #eee; } }', 'utf8');
const passDark = await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev2, conditionId: 'COND-DARK' } });
assert.ok(!passDark.isError);
await mcp.callTool({ name: 'vg_gov_authorize', arguments: { operatorId: 'Mohammad Rehan', scope: 'STAGE_3_2_REV2_RERUN', mode: 'SCRIPTED_DEMO' } });
const finalComplete = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
if (finalComplete.completed !== true) {
  console.error('FINAL_COMPLETE_DIAG:', JSON.stringify(finalComplete));
}
assert.equal(finalComplete.completed, true, 'Final completion must return completed: true');

// D1: Package evidence via MCP, then via Playwright, and verify both packages + MCP evidence_status
const mcpPkg = JSON.parse((await mcp.callTool({ name: 'vg_gov_package_evidence', arguments: {} })).content[0].text);
assert.equal(mcpPkg.zipVerification.ok, true, 'MCP evidence package verification must pass');
assert.equal(mcpPkg.collected.revision, 2);

await page.getByTestId('gov-package-evidence-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-op-log"]')?.textContent?.includes('"zipVerification"'));
const mcpEvStatus = JSON.parse((await mcp.callTool({ name: 'vg_gov_evidence_status', arguments: {} })).content[0].text);
assert.equal(mcpEvStatus.lastPackage?.verified, true, 'MCP evidence_status must observe verified UI package');
assert.ok(fs.existsSync(mcpPkg.zip.zipPath), 'Earlier MCP evidence ZIP must remain preserved');

// 8. Explicit export & fresh-location restoration
const exported = JSON.parse((await mcp.callTool({ name: 'vg_gov_export', arguments: {} })).content[0].text);
const freshU = path.join(tmpDir, 'fresh-u.json');
const freshA = path.join(tmpDir, 'fresh-a.json');
const restRes = await mcp.callTool({ name: 'vg_gov_restore', arguments: { unifiedStatePath: freshU, authorityStatePath: freshA, exportedRecord: exported } });
assert.ok(!restRes.isError);

await browser.close();
apiServer.close();
staticServer.close();
await mcp.close();

console.log(JSON.stringify({
  ok: true,
  singleAuthoritativeOwner: true,
  projectId: mcpStatusAfterUiRevise.projectId,
  revisionAfterUiRevise: mcpStatusAfterUiRevise.revision,
  rejectedRevisionPreservedFullState: true,
  blockedCompletionBeforeCssFix: !(blockedComplete.completed ?? blockedComplete.ok),
  darkModePassedAfterCssFix: !passDark.isError,
  freshRestoreVerified: fs.existsSync(freshU) && fs.existsSync(freshA),
  screenshot: '.local-tests/stage3.2-authoritative-shared-state.png',
}, null, 2));
