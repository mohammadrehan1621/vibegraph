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

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-live-shared-'));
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

// 1. Start MCP server over StdioClientTransport
const transport = new StdioClientTransport({
  command: 'node',
  args: [path.resolve('mcp-server/dist/index.js')],
  env: {
    ...process.env,
    VIBEGRAPH_GOV_STATE_DIR: tmpDir,
    VIBEGRAPH_GOV_APPROVED_SCRIPTS: `${acceptRev1},${acceptRev2}`,
  },
});
const mcp = new Client({ name: 'vibegraph-live-shared-test', version: '1.3.0' });
await mcp.connect(transport);

// Step 1: Initialize project through MCP
const initRes = JSON.parse((await mcp.callTool({
  name: 'vg_gov_init',
  arguments: { projectId: 'portfolio-site', workspacePath: siteDir, initialIntent: 'Build deterministic portfolio website' },
})).content[0].text);
assert.equal(initRes.state.projectId, 'portfolio-site');

// Define & confirm requirement, compile & bind, authorize, define conditions, run rev1 acceptance, complete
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
const initComplete = await mcp.callTool({ name: 'vg_gov_complete', arguments: {} });
assert.ok(!initComplete.isError);

// Export from MCP & load into shared UI service
const exportedFromMcp = JSON.parse((await mcp.callTool({ name: 'vg_gov_export', arguments: {} })).content[0].text);
const uiService = new OperationalGovernanceService({
  unifiedStatePath: unifiedPath,
  authorityStatePath: authorityPath,
  operatorSecret: 'vibegraph-stage3.2-local-secret',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1, acceptRev2],
});
uiService.restoreIntegratedRecord({ unifiedStatePath: unifiedPath, authorityStatePath: authorityPath, exportedRecord: exportedFromMcp });

// Start UI API server + static dist server
const apiServer = createGovernanceUiServer(uiService);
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

// Step 2 & 8: Launch Playwright, observe MCP-initialized project graphically, then revise graphically
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${staticPort}/?page=governance&apiBase=http://127.0.0.1:${apiPort}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"portfolio-site"'));

await page.getByTestId('gov-revise-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"revision": 2'));
await page.screenshot({ path: path.resolve('.local-tests/stage3.2-live-shared-state.png'), fullPage: true });

// Step 9: Sync & observe revised state through MCP
const exportedFromUi = uiService.exportIntegratedRecord();
await mcp.callTool({ name: 'vg_gov_restore', arguments: { unifiedStatePath: unifiedPath, authorityStatePath: authorityPath, exportedRecord: exportedFromUi } });
const mcpStatusAfterUiRevise = JSON.parse((await mcp.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
assert.equal(mcpStatusAfterUiRevise.revision, 2);

// Negative revision check: unknown requirement leaves revision unchanged at 2
const badRev = await mcp.callTool({ name: 'vg_gov_revise', arguments: { unifiedReqId: 'REQ-UNKNOWN', discoveryNodeId: 'req-objective', newSpec: 'bad' } });
assert.ok(badRev.isError || badRev.content[0].text.includes('UNKNOWN_REQUIREMENT'));
const mcpStatusAfterBadRev = JSON.parse((await mcp.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
assert.equal(mcpStatusAfterBadRev.revision, 2);

// Step 11 & 12: Failing dark-mode acceptance blocks, then fixed CSS passes
const failDark = await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev2, conditionId: 'COND-HTML' } });
assert.ok(failDark.isError || failDark.content[0].text.includes('false') || failDark.content[0].text.includes('ERR_ASSERTION'));

fs.writeFileSync(path.join(siteDir, 'styles.css'), '@media (prefers-color-scheme: dark) { body { color: #eee; } }', 'utf8');
const passDark = await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev2, conditionId: 'COND-HTML' } });
assert.ok(!passDark.isError);

await browser.close();
apiServer.close();
staticServer.close();
await mcp.close();

console.log(JSON.stringify({
  ok: true,
  projectId: mcpStatusAfterUiRevise.projectId,
  revisionAfterUiRevise: mcpStatusAfterUiRevise.revision,
  unknownReqPreservedRevision: mcpStatusAfterBadRev.revision === 2,
  darkModeFailThenPass: true,
  screenshot: '.local-tests/stage3.2-live-shared-state.png',
}, null, 2));
