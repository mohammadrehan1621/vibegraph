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

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s44-live-'));
const STATE_AUTH_KEY = 'stage4.4-live-secret-key-0123456789abcdef';

const service = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'unified.json'),
  authorityStatePath: path.join(tmpDir, 'authority.json'),
  operatorSecret: 'op-secret-s44',
  expectedOperatorId: 'Mohammad Rehan',
  stateAuthKey: STATE_AUTH_KEY,
  requireAuthenticatedState: true,
  requireTrustedRecovery: true,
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
const mcp = new Client({ name: 's44-live-client', version: '1.0.0' }, { capabilities: {} });
await mcp.connect(transport);

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const page = await browser.newPage();

try {
  const { tools } = await mcp.listTools();
  assert.equal(tools.length, 59, `Expected 59 MCP tools (4.4 compat), got ${tools.length}`);
  assert.ok(tools.some((t) => t.name === 'vg_gov_recovery_status'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_commit_checkpoint'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_recover_checkpoint'));

  const callTool = async (name, args = {}) => {
    const res = await mcp.callTool({ name, arguments: args });
    const text = res.content?.[0]?.text || '{}';
    assert.ok(!text.includes(STATE_AUTH_KEY), `Auth key leaked in ${name}`);
    return JSON.parse(text);
  };

  await callTool('vg_gov_init', {
    projectId: 's44-live-proj',
    workspaceRoot: tmpDir,
    conversationId: 'conv-s44',
    sessionId: 'sess-s44',
    initialIntent: 'Build deterministic portfolio website',
  });
  await callTool('vg_gov_define_req', { id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  await callTool('vg_gov_confirm', { nodeId: 'req-objective' });
  await callTool('vg_gov_compile_bind', { gateBindings: [{ gateId: 'G1', title: 'Node', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node --version' }] });
  await callTool('vg_gov_authorize', { operatorId: 'Mohammad Rehan', scope: 'S44_D', mode: 'SCRIPTED_DEMO' });

  const preRec = await callTool('vg_gov_recovery_status');
  assert.equal(preRec.ok, false);
  assert.equal(preRec.reason, 'MISSING_CONTINUITY_ANCHOR');

  await page.goto(`${uiBase}/?page=governance&apiBase=${encodeURIComponent(apiBase)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="gov-recovery-json"]');
  const uiPreText = await page.textContent('[data-testid="gov-recovery-json"]');
  assert.ok(uiPreText.includes('MISSING_CONTINUITY_ANCHOR'));
  assert.ok(!uiPreText.includes(STATE_AUTH_KEY));

  // Commit checkpoint via UI button
  await page.click('[data-testid="btn-commit-checkpoint"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="gov-recovery-json"]')?.textContent?.includes('IDEMPOTENT_COMMITTED_CHECKPOINT'));

  // MCP sees identical committed state
  const postRec = await callTool('vg_gov_recovery_status');
  assert.equal(postRec.ok, true);
  assert.equal(postRec.committedRevision, 1);
  assert.equal(postRec.committedSequence, 1);

  // Recover via MCP
  const recRes = await callTool('vg_gov_recover_checkpoint');
  assert.equal(recRes.projectId, 's44-live-proj');
  assert.equal(recRes.revision, 1);

  console.log(JSON.stringify({ ok: true, milestone: '4.4-D-s47-compat', mcpTools: tools.length, liveVerified: true }, null, 2));
} finally {
  await browser.close();
  await mcp.close();
  uiServer.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
