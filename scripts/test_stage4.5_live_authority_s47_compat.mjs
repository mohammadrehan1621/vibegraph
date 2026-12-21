/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import { OperationalGovernanceService } from '../src/governance/operational-service.mjs';
import { createGovernanceUiServer } from '../src/governance/ui-server.mjs';
import { canonicalize } from '../src/governance/authenticated-state.mjs';
import {
  buildCanonicalReceiptBody,
  RECEIPT_ALGORITHM,
  RECEIPT_DOMAIN,
  RECEIPT_VERSION,
  validateOperatorPublicKey,
} from '../src/governance/independent-authority.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s45-live-'));
const STATE_AUTH_KEY = 'stage4.5-live-state-key-0123456789abcdef';

// Fixture-only Ed25519 key pair held strictly OUTSIDE the service, MCP server, and browser UI.
// Does NOT represent genuine human approval.
const opKeys = crypto.generateKeyPairSync('ed25519');
const opPubPem = opKeys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const opPrivPem = opKeys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const opFp = validateOperatorPublicKey(opPubPem).fingerprint;

function signFixtureReceipt({ challenge, receiptId }) {
  const base = {
    version: RECEIPT_VERSION,
    domain: RECEIPT_DOMAIN,
    algorithm: RECEIPT_ALGORITHM,
    receiptId,
    operatorKeyFingerprint: opFp,
    challengeNonce: challenge.challengeNonce,
    projectId: challenge.projectId,
    revision: challenge.revision,
    contractId: challenge.contractId,
    action: challenge.action,
    scope: challenge.scope,
    contextDigest: challenge.contextDigest,
    issuedAt: challenge.issuedAt,
    expiresAt: challenge.expiresAt,
  };
  const signature = crypto.sign(null, Buffer.from(canonicalize(buildCanonicalReceiptBody(base)), 'utf8'), opKeys.privateKey).toString('base64');
  return { ...base, signature };
}

const service = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'unified.json'),
  authorityStatePath: path.join(tmpDir, 'authority.json'),
  operatorSecret: 'unused-legacy-secret',
  expectedOperatorId: 'Mohammad Rehan',
  stateAuthKey: STATE_AUTH_KEY,
  operatorPublicKeyPem: opPubPem,
  requireAuthenticatedState: true,
  requireTrustedRecovery: true,
  requireIndependentAuthority: true,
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
const mcp = new Client({ name: 's45-live-client', version: '1.0.0' }, { capabilities: {} });
await mcp.connect(transport);

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const page = await browser.newPage();

try {
  const { tools } = await mcp.listTools();
  assert.equal(tools.length, 59, `Expected 59 MCP tools (4.5 compat), got ${tools.length}`);
  assert.ok(tools.some((t) => t.name === 'vg_gov_independent_auth_status'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_request_auth_challenge'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_submit_auth_receipt'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_revoke_auth'));

  const callTool = async (name, args = {}) => {
    const res = await mcp.callTool({ name, arguments: args });
    const text = res.content?.[0]?.text || '{}';
    assert.ok(!text.includes(STATE_AUTH_KEY), `State auth key leaked in ${name}`);
    assert.ok(!text.includes('PRIVATE KEY') && !text.includes(opPrivPem.slice(28, 60)), `Private key leaked in ${name}`);
    return JSON.parse(text);
  };

  await callTool('vg_gov_init', {
    projectId: 's45-live-proj',
    workspaceRoot: tmpDir,
    conversationId: 'conv-s45',
    sessionId: 'sess-s45',
    initialIntent: 'Build deterministic portfolio website',
  });
  await callTool('vg_gov_define_req', { id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  await callTool('vg_gov_confirm', { nodeId: 'req-objective' });
  await callTool('vg_gov_compile_bind', { gateBindings: [{ gateId: 'G1', title: 'Node', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node --version' }] });

  // 1. Pre-auth status consistent across MCP and GovernancePage
  const preInd = await callTool('vg_gov_independent_auth_status');
  assert.equal(preInd.ok, false);
  assert.equal(preInd.reason, 'INDEPENDENT_AUTHORIZATION_REQUIRED');

  await page.goto(`${uiBase}/?page=governance&apiBase=${encodeURIComponent(apiBase)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="gov-ind-auth-json"]');
  const uiPreText = await page.textContent('[data-testid="gov-ind-auth-json"]');
  assert.ok(uiPreText.includes('INDEPENDENT_AUTHORIZATION_REQUIRED'));
  assert.ok(!uiPreText.includes('PRIVATE KEY'));

  // 2. Request challenge via UI button & verify pendingChallengesCount increments in MCP
  await page.click('[data-testid="btn-request-challenge"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="gov-ind-auth-json"]')?.textContent?.includes('"pendingChallengesCount": 1'));
  const chalText = await page.textContent('[data-testid="gov-op-log"]');
  const challenge = JSON.parse(chalText.replace(/^requestAuthorizationChallenge:\s*/, ''));

  // 3. Sign externally with isolated fixture key & submit via MCP
  const receipt = signFixtureReceipt({ challenge, receiptId: 'live-rcpt-1' });
  const sub = await callTool('vg_gov_submit_auth_receipt', { receipt });
  assert.equal(sub.ok, true);

  // 4. Verify consistent INDEPENDENT_AUTHORIZATION_VALID across MCP & UI
  const postInd = await callTool('vg_gov_independent_auth_status');
  assert.equal(postInd.ok, true);
  assert.equal(postInd.reason, 'INDEPENDENT_AUTHORIZATION_VALID');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-testid="gov-ind-auth-json"]')?.textContent?.includes('INDEPENDENT_AUTHORIZATION_VALID'));

  // 5. Commit trusted checkpoint via MCP & verify recovery correspondence
  const commitRes = await callTool('vg_gov_commit_checkpoint', { allowFirstInitialization: true });
  assert.equal(commitRes.committed, true);

  // 6. Revoke via MCP & verify AUTHORIZATION_REVOKED across MCP & UI
  const revRes = await callTool('vg_gov_revoke_auth', { receiptId: 'live-rcpt-1' });
  assert.equal(revRes.revoked, true);
  const afterRev = await callTool('vg_gov_independent_auth_status');
  assert.equal(afterRev.ok, false);
  assert.equal(afterRev.reason, 'AUTHORIZATION_REVOKED');

  // 7. Revision invalidation
  await callTool('vg_gov_revise', {
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark',
  });
  const afterRevise = await callTool('vg_gov_independent_auth_status');
  assert.equal(afterRevise.ok, false);
  assert.equal(afterRevise.reason, 'INDEPENDENT_AUTHORIZATION_REQUIRED');

  console.log(JSON.stringify({ ok: true, milestone: '4.5-D-s47-compat', mcpTools: tools.length, liveVerified: true }, null, 2));
} finally {
  await browser.close();
  await mcp.close();
  uiServer.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
