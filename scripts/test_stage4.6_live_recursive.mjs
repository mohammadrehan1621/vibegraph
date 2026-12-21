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

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s46-live-'));
const govRoot = path.join(tmpDir, 'governing');
const candRoot = path.join(tmpDir, 'candidate');
fs.mkdirSync(govRoot, { recursive: true });
fs.mkdirSync(candRoot, { recursive: true });

const govScript = path.join(govRoot, 'verify.mjs');
fs.writeFileSync(govScript, "console.log('gov-ok');\n", 'utf8');
const candFile = path.join(candRoot, 'policy-check.mjs');
fs.writeFileSync(candFile, 'export const ok = true;\n', 'utf8');
const frozenDigest = crypto.createHash('sha256').update('S46-01..S46-04-LIVE').digest('hex');

const STATE_AUTH_KEY = 'stage4.6-live-state-key-0123456789abcdef';

// Fixture-only Ed25519 key pair held strictly OUTSIDE service, MCP, and browser UI.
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
  unifiedStatePath: path.join(govRoot, 'unified.json'),
  authorityStatePath: path.join(govRoot, 'authority.json'),
  operatorSecret: 'unused-legacy-secret',
  expectedOperatorId: 'Mohammad Rehan',
  stateAuthKey: STATE_AUTH_KEY,
  operatorPublicKeyPem: opPubPem,
  requireAuthenticatedState: true,
  requireTrustedRecovery: true,
  requireIndependentAuthority: true,
  requireRecursiveGovernance: true,
  approvedScripts: [govScript],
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
const mcp = new Client({ name: 's46-live-client', version: '1.0.0' }, { capabilities: {} });
await mcp.connect(transport);

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const page = await browser.newPage();

try {
  const { tools } = await mcp.listTools();
  assert.equal(tools.length, 59, `Expected 59 MCP tools, got ${tools.length}`);
  assert.ok(tools.some((t) => t.name === 'vg_gov_recursive_status'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_register_recursive_task'));
  assert.ok(tools.some((t) => t.name === 'vg_gov_record_recursive_verification'));

  const callTool = async (name, args = {}) => {
    const res = await mcp.callTool({ name, arguments: args });
    const text = res.content?.[0]?.text || '{}';
    assert.ok(!text.includes(STATE_AUTH_KEY), `State auth key leaked in ${name}`);
    assert.ok(!text.includes('PRIVATE KEY') && !text.includes(opPrivPem.slice(28, 60)), `Private key leaked in ${name}`);
    return JSON.parse(text);
  };

  // 1. Register genuine non-website SELF_EVOLUTION_ENGINEERING task via MCP
  const spec = await callTool('vg_gov_register_recursive_task', {
    taskId: 'VG-S46-LIVE-1',
    intent: 'Enforce isolated candidate verification in VibeGraph',
    requirements: ['REQ-S46-01', 'REQ-S46-02'],
    governingRef: { commit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d', tag: 'vibegraph-phase4.5-bounded-accepted-v1', root: govRoot },
    candidateRoot: candRoot,
    candidateCommit: 'cand-live-001',
    relativeFiles: ['policy-check.mjs'],
    frozenCriteriaDigest: frozenDigest,
    requiredRegressionSuites: ['stage4.1', 'stage4.2', 'stage4.3', 'stage4.4', 'stage4.5'],
  });
  assert.equal(spec.intentType, 'SELF_EVOLUTION_ENGINEERING');

  // 2. Reject circular self-claim
  await callTool('vg_gov_record_recursive_verification', {
    source: 'CANDIDATE_SELF_CLAIM',
    governingCommit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d',
    suiteResults: { 'stage4.1': { exitCode: 0 }, 'stage4.2': { exitCode: 0 }, 'stage4.3': { exitCode: 0 }, 'stage4.4': { exitCode: 0 }, 'stage4.5': { exitCode: 0 } },
  });
  const selfClaimSt = await callTool('vg_gov_recursive_status');
  assert.equal(selfClaimSt.reason, 'CIRCULAR_SELF_VALIDATION_REJECTED');

  // 3. Verify GovernancePage shows exact same status
  await page.goto(`${uiBase}/?page=governance&apiBase=${encodeURIComponent(apiBase)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="gov-recursive-json"]');
  const uiSelfText = await page.textContent('[data-testid="gov-recursive-json"]');
  assert.ok(uiSelfText.includes('CIRCULAR_SELF_VALIDATION_REJECTED'));
  assert.ok(uiSelfText.includes('"actualPromoted": false'));

  // 4. Record governing verification & satisfy independent authorization via MCP
  await callTool('vg_gov_record_recursive_verification', {
    source: 'GOVERNING_REFERENCE',
    governingCommit: '5e63f64b1ed7822c0ae9baa0aaef0d145e27190d',
    suiteResults: { 'stage4.1': { exitCode: 0 }, 'stage4.2': { exitCode: 0 }, 'stage4.3': { exitCode: 0 }, 'stage4.4': { exitCode: 0 }, 'stage4.5': { exitCode: 0 } },
  });
  await callTool('vg_gov_init', {
    projectId: 'vg-s46-live',
    workspaceRoot: candRoot,
    conversationId: 'conv-s46',
    sessionId: 'sess-s46',
    initialIntent: 'Build deterministic portfolio website',
  });
  await callTool('vg_gov_define_req', { id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  await callTool('vg_gov_confirm', { nodeId: 'req-objective' });
  await callTool('vg_gov_compile_bind', { gateBindings: [{ gateId: 'G1', title: 'Node', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node --version' }] });
  const ch = await callTool('vg_gov_request_auth_challenge', { action: 'AUTHORIZE_WORK', scope: 'RECURSIVE_LIVE', ttlMs: 60000 });
  const sub = await callTool('vg_gov_submit_auth_receipt', { receipt: signFixtureReceipt({ challenge: ch, receiptId: 'live-s46-rcpt' }) });
  assert.equal(sub.ok, true);

  // 5. Consistent RECURSIVE_PROMOTION_ELIGIBLE (and actualPromoted: false) across MCP and UI
  const elig = await callTool('vg_gov_recursive_status');
  assert.equal(elig.eligible, true);
  assert.equal(elig.reason, 'RECURSIVE_PROMOTION_ELIGIBLE');
  assert.equal(elig.actualPromoted, false);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-testid="gov-recursive-json"]')?.textContent?.includes('RECURSIVE_PROMOTION_ELIGIBLE'));

  // 6. Candidate source drift detected
  fs.writeFileSync(candFile, 'export const ok = false;\n', 'utf8');
  const drift = await callTool('vg_gov_recursive_status');
  assert.equal(drift.eligible, false);
  assert.equal(drift.reason, 'CANDIDATE_SOURCE_DRIFT');

  console.log(JSON.stringify({ ok: true, milestone: '4.6-D', mcpTools: tools.length, liveVerified: true }, null, 2));
} finally {
  await browser.close();
  await mcp.close();
  uiServer.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
