/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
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

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s41-live-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
const acceptRev1 = path.join(tmpDir, 'accept-rev1.mjs');
fs.writeFileSync(acceptRev1, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const h = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'index.html'))}, 'utf8'); assert.ok(h.includes('<main>'));`, 'utf8');

const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1],
  requireSemanticCorrespondence: true,
});

const apiServer = createGovernanceUiServer(svc);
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

const transport = new StdioClientTransport({
  command: 'node',
  args: [path.resolve('mcp-server/dist/index.js')],
  env: { ...process.env, VIBEGRAPH_GOV_API_URL: `http://127.0.0.1:${apiPort}` },
});
const mcp = new Client({ name: 'vibegraph-s41-live', version: '1.0.0' });
await mcp.connect(transport);

const { tools } = await mcp.listTools();
assert.equal(tools.length, 44);

await mcp.callTool({ name: 'vg_gov_init', arguments: { projectId: 'portfolio-site', workspacePath: siteDir, initialIntent: 'Build deterministic portfolio website' } });
await mcp.callTool({ name: 'vg_gov_define_req', arguments: { id: 'REQ-HERO-1', title: 'Hero', description: 'Render <main>' } });
await mcp.callTool({ name: 'vg_gov_confirm', arguments: { nodeId: 'req-objective' } });
await mcp.callTool({ name: 'vg_gov_compile_bind', arguments: { gateBindings: [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }] } });
await mcp.callTool({ name: 'vg_gov_authorize', arguments: { operatorId: 'Mohammad Rehan', scope: 'S41_D', mode: 'SCRIPTED_DEMO' } });
await mcp.callTool({ name: 'vg_gov_define_conditions', arguments: { conditions: [{ id: 'COND-1', requirementId: 'REQ-HERO-1', mandatory: true }] } });
await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: acceptRev1, conditionId: 'COND-1' } });

// Blocked before semantic correspondence
const blocked = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(blocked.completed, false);
assert.equal(blocked.reason, 'SEMANTIC_CORRESPONDENCE_UNQUALIFIED');

// Record valid correspondence -> completion permitted
const st = JSON.parse((await mcp.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
await mcp.callTool({
  name: 'vg_gov_record_correspondence',
  arguments: {
    projectId: st.projectId, revision: st.revision, requirementId: 'REQ-HERO-1',
    discoveryNodeId: 'req-objective', contractId: st.contractId, conditionId: 'COND-1',
    status: 'VALID', humanReviewed: true,
    review: { reviewerId: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Live test' },
  },
});
const semOk = JSON.parse((await mcp.callTool({ name: 'vg_gov_semantic_status', arguments: {} })).content[0].text);
assert.equal(semOk.ok, true);
const compOk = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(compOk.completed, true);

// Playwright graphical revision invalidates semantic correspondence
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${staticPort}/?page=governance&apiBase=http://127.0.0.1:${apiPort}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"portfolio-site"'));
await page.getByTestId('gov-revise-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"revision": 2'));

const semAfterRev = JSON.parse((await mcp.callTool({ name: 'vg_gov_semantic_status', arguments: {} })).content[0].text);
assert.equal(semAfterRev.ok, false);

await browser.close();
apiServer.close();
staticServer.close();
await mcp.close();

console.log(JSON.stringify({ ok: true, milestone: '4.1-D', totalTools: tools.length, blockedBeforeCorr: true, completedAfterCorr: true, invalidatedAfterUiRevise: !semAfterRev.ok }, null, 2));
