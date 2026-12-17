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

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s42-live-'));
const okScript = path.join(tmpDir, 'ok.mjs');
fs.writeFileSync(okScript, 'console.log("S42_LIVE_OK");', 'utf8');

const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [okScript],
  requireVerificationCoverage: true,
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
const mcp = new Client({ name: 'vibegraph-s42-live', version: '1.0.0' });
await mcp.connect(transport);

const { tools } = await mcp.listTools();
assert.equal(tools.length, 46);

await mcp.callTool({ name: 'vg_gov_init', arguments: { projectId: 'portfolio-site', workspacePath: tmpDir, initialIntent: 'Build deterministic portfolio website' } });
await mcp.callTool({ name: 'vg_gov_define_req', arguments: { id: 'REQ-HERO-1', title: 'Hero', description: 'Render <main>' } });
await mcp.callTool({ name: 'vg_gov_confirm', arguments: { nodeId: 'req-objective' } });
await mcp.callTool({ name: 'vg_gov_compile_bind', arguments: { gateBindings: [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }] } });
await mcp.callTool({ name: 'vg_gov_authorize', arguments: { operatorId: 'Mohammad Rehan', scope: 'S42_D', mode: 'SCRIPTED_DEMO' } });
await mcp.callTool({ name: 'vg_gov_define_conditions', arguments: { conditions: [{ id: 'UNIT', requirementId: 'REQ-HERO-1', mandatory: true }, { id: 'INTEGRATION', requirementId: 'REQ-HERO-1', mandatory: true }] } });

// 1. Undefined obligations block completion
const c0 = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(c0.completed, false);
assert.equal(c0.reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');

// 2. Define obligations; run UNIT only -> still blocked
await mcp.callTool({ name: 'vg_gov_define_obligations', arguments: { obligations: [{ requirementId: 'REQ-HERO-1', category: 'UNIT' }, { requirementId: 'REQ-HERO-1', category: 'INTEGRATION' }] } });
await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: okScript, conditionId: 'UNIT' } });
const c1 = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(c1.completed, false);
assert.equal(c1.reason, 'VERIFICATION_COVERAGE_UNQUALIFIED');

// 3. Run INTEGRATION -> completion permitted
await mcp.callTool({ name: 'vg_gov_run_acceptance', arguments: { scriptPath: okScript, conditionId: 'INTEGRATION' } });
const covOk = JSON.parse((await mcp.callTool({ name: 'vg_gov_coverage_status', arguments: {} })).content[0].text);
assert.equal(covOk.ok, true);
const c2 = JSON.parse((await mcp.callTool({ name: 'vg_gov_complete', arguments: {} })).content[0].text);
assert.equal(c2.completed, true);

// 4. Playwright graphical revision invalidates coverage
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${staticPort}/?page=governance&apiBase=http://127.0.0.1:${apiPort}`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"portfolio-site"'));
await page.getByTestId('gov-revise-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"revision": 2'));

const covAfterRev = JSON.parse((await mcp.callTool({ name: 'vg_gov_coverage_status', arguments: {} })).content[0].text);
assert.equal(covAfterRev.ok, false);

await browser.close();
apiServer.close();
staticServer.close();
await mcp.close();

console.log(JSON.stringify({ ok: true, milestone: '4.2-D', totalTools: tools.length, blockedBeforeFullCoverage: true, completedAfterFullCoverage: true, invalidatedAfterUiRevise: !covAfterRev.ok }, null, 2));
