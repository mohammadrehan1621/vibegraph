import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import { OperationalGovernanceService } from '../src/governance/operational-service.mjs';
import { createGovernanceUiServer } from '../src/governance/ui-server.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s43-live-'));
const STATE_AUTH_KEY = 'stage4.3-live-secret-key-0123456789abcdef';

const service = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'unified.json'),
  authorityStatePath: path.join(tmpDir, 'authority.json'),
  operatorSecret: 'op-secret-s43',
  expectedOperatorId: 'Mohammad Rehan',
  stateAuthKey: STATE_AUTH_KEY,
  requireAuthenticatedState: true,
});

const server = createGovernanceUiServer(service);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const apiBase = `http://127.0.0.1:${port}`;

const distDir = path.resolve('dist');
const uiServer = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  let filePath = path.join(distDir, reqPath === '/' || reqPath === '/governance' ? 'index.html' : reqPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }
  const ext = path.extname(filePath);
  const mime = ext === '.js' ? 'application/javascript' : ext === '.css' ? 'text/css' : 'text/html';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((resolve) => uiServer.listen(0, '127.0.0.1', resolve));
const uiBase = `http://127.0.0.1:${uiServer.address().port}`;

const transport = new StdioClientTransport({
  command: 'node',
  args: [path.resolve('mcp-server/dist/index.js')],
  env: { ...process.env, VIBEGRAPH_GOV_API_URL: apiBase },
});
const mcp = new Client({ name: 's43-live-client', version: '1.0.0' }, { capabilities: {} });
await mcp.connect(transport);

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const page = await browser.newPage();

try {
  const { tools } = await mcp.listTools();
  assert.equal(tools.length, 49, `Expected 49 MCP tools, got ${tools.length}`);
  assert.ok(tools.some((t) => t.name === 'vg_gov_auth_status'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_export_authenticated'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_restore_authenticated'));

  const callTool = async (name, args = {}) => {
    const res = await mcp.callTool({ name, arguments: args });
    const text = res.content?.[0]?.text || '{}';
    assert.ok(!text.includes(STATE_AUTH_KEY), `Auth key leaked in ${name}`);
    return JSON.parse(text);
  };

  await callTool('vg_gov_init', {
    projectId: 's43-live-proj',
    workspaceRoot: tmpDir,
    conversationId: 'conv-s43',
    sessionId: 'sess-s43',
    initialIntent: 'Build deterministic portfolio website',
  });
  await callTool('vg_gov_define_req', { id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  await callTool('vg_gov_confirm', { nodeId: 'req-objective' });
  await callTool('vg_gov_compile_bind', { gateBindings: [{ gateId: 'G1', title: 'Node version', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node --version' }] });
  await callTool('vg_gov_authorize', { operatorId: 'Mohammad Rehan', scope: 'S43_D', mode: 'SCRIPTED_DEMO' });

  // Before export, auth status is AUTHENTICATED_STATE_REQUIRED
  const preAuth = await callTool('vg_gov_auth_status');
  assert.equal(preAuth.ok, false);
  assert.equal(preAuth.reason, 'AUTHENTICATED_STATE_REQUIRED');

  // Open GovernancePage and verify consistent auth status
  await page.goto(`${uiBase}/?page=governance&apiBase=${encodeURIComponent(apiBase)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="gov-auth-json"]');
  const uiPreAuthText = await page.textContent('[data-testid="gov-auth-json"]');
  assert.ok(uiPreAuthText.includes('AUTHENTICATED_STATE_REQUIRED'));
  assert.ok(!uiPreAuthText.includes(STATE_AUTH_KEY));

  // Export authenticated via UI button
  await page.click('[data-testid="btn-export-auth"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="gov-auth-json"]')?.textContent?.includes('AUTHENTICATED_STATE_VERIFIED'));

  // Verify MCP sees the exact same verified status
  const postAuth = await callTool('vg_gov_auth_status');
  assert.equal(postAuth.ok, true);
  assert.equal(postAuth.reason, 'AUTHENTICATED_STATE_VERIFIED');

  // Export via MCP and test tampered restore rejection
  const env = await callTool('vg_gov_export_authenticated');
  const tampered = JSON.parse(JSON.stringify(env));
  tampered.mac = '0'.repeat(64);
  const badRestore = await mcp.callTool({ name: 'vg_gov_restore_authenticated', arguments: { envelope: tampered } });
  assert.ok(badRestore.isError || badRestore.content[0].text.includes('AUTHENTICATED_RESTORE_REJECTED'));

  // State preserved after rejected restoration
  const afterReject = await callTool('vg_gov_auth_status');
  assert.equal(afterReject.ok, true);
  assert.equal(afterReject.projectId, 's43-live-proj');

  // Revision invalidates prior authenticated envelope
  await callTool('vg_gov_revise', {
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark',
  });
  const afterRevise = await callTool('vg_gov_auth_status');
  assert.equal(afterRevise.ok, false);
  assert.equal(afterRevise.reason, 'AUTHENTICATED_STATE_REVISION_MISMATCH');

  console.log(JSON.stringify({ ok: true, milestone: '4.3-D', mcpTools: tools.length, liveVerified: true }, null, 2));
} finally {
  await browser.close();
  await mcp.close();
  uiServer.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
