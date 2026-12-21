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
import { canonicalize, verifyStateEnvelope } from '../src/governance/authenticated-state.mjs';
import {
  buildCanonicalReceiptBody,
  RECEIPT_ALGORITHM,
  RECEIPT_DOMAIN,
  RECEIPT_VERSION,
  validateOperatorPublicKey,
} from '../src/governance/independent-authority.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s47-int-'));
const govRoot = path.join(tmpDir, 'governing');
const candRoot = path.join(tmpDir, 'candidate');
fs.mkdirSync(govRoot, { recursive: true });
fs.mkdirSync(candRoot, { recursive: true });

const govScript = path.join(govRoot, 'verify.mjs');
fs.writeFileSync(govScript, "console.log('s47-live-ok');\n", 'utf8');
const candFile = path.join(candRoot, 'component.mjs');
fs.writeFileSync(candFile, 'export const version = 1;\n', 'utf8');
const frozenDigest = crypto.createHash('sha256').update('S47-01..S47-04-INTEGRATED').digest('hex');

const STATE_AUTH_KEY = 'stage4.7-integrated-state-key-0123456789abcdef';

// Fixture-only Ed25519 key pair held strictly OUTSIDE service, MCP, and browser UI.
// Does NOT represent genuine independent human authorization.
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

const uPath = path.join(govRoot, 'unified.json');
const aPath = path.join(govRoot, 'authority.json');

const service = new OperationalGovernanceService({
  unifiedStatePath: uPath,
  authorityStatePath: aPath,
  operatorSecret: 'unused-legacy-secret',
  expectedOperatorId: 'Mohammad Rehan',
  stateAuthKey: STATE_AUTH_KEY,
  operatorPublicKeyPem: opPubPem,
  requireSemanticCorrespondence: true,
  requireVerificationCoverage: true,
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
const mcp = new Client({ name: 's47-integrated-client', version: '1.0.0' }, { capabilities: {} });
await mcp.connect(transport);

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const page = await browser.newPage();

try {
  // 1. Verify exact 59-tool MCP inventory
  const { tools } = await mcp.listTools();
  assert.equal(tools.length, 59, `Expected 59 MCP tools, got ${tools.length}`);

  const callTool = async (name, args = {}) => {
    const res = await mcp.callTool({ name, arguments: args });
    const text = res.content?.[0]?.text || '{}';
    assert.ok(!text.includes(STATE_AUTH_KEY), `State auth key leaked in ${name}`);
    assert.ok(!text.includes('PRIVATE KEY') && !text.includes(opPrivPem.slice(28, 60)), `Private key leaked in ${name}`);
    return JSON.parse(text);
  };

  // 2. Register recursive task & verify governing criteria via MCP
  await callTool('vg_gov_register_recursive_task', {
    taskId: 'VG-S47-LIVE-1',
    intent: 'Qualify collective 6-policy architecture in VibeGraph',
    requirements: ['REQ-S47-01', 'REQ-S47-02', 'REQ-S47-03', 'REQ-S47-04'],
    governingRef: { commit: '4cfb0fbdbaa4b054ac2f9fbca432aa0451727014', tag: 'vibegraph-phase4.6-bounded-accepted-v1', root: govRoot },
    candidateRoot: candRoot,
    candidateCommit: 'cand-s47-live',
    relativeFiles: ['component.mjs'],
    frozenCriteriaDigest: frozenDigest,
    requiredRegressionSuites: ['s41', 's42', 's43', 's44', 's45', 's46'],
  });
  await callTool('vg_gov_record_recursive_verification', {
    source: 'GOVERNING_REFERENCE',
    governingCommit: '4cfb0fbdbaa4b054ac2f9fbca432aa0451727014',
    suiteResults: { s41: { exitCode: 0 }, s42: { exitCode: 0 }, s43: { exitCode: 0 }, s44: { exitCode: 0 }, s45: { exitCode: 0 }, s46: { exitCode: 0 } },
  });

  // 3. Complete full 6-policy lifecycle via MCP
  await callTool('vg_gov_init', {
    projectId: 'vg-s47-live',
    workspaceRoot: candRoot,
    conversationId: 'conv-s47',
    sessionId: 'sess-s47',
    initialIntent: 'Build deterministic portfolio website',
  });
  await callTool('vg_gov_define_req', { id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  await callTool('vg_gov_confirm', { nodeId: 'req-objective' });
  await callTool('vg_gov_compile_bind', { gateBindings: [{ gateId: 'G1', title: 'Node', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node --version' }] });
  await callTool('vg_gov_define_conditions', { conditions: [{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }] });
  await callTool('vg_gov_define_obligations', { obligations: [{ requirementId: 'REQ-1', category: 'UNIT' }] });

  const ch = await callTool('vg_gov_request_auth_challenge', { action: 'AUTHORIZE_WORK', scope: 'S47_LIVE', ttlMs: 60000 });
  const sub = await callTool('vg_gov_submit_auth_receipt', { receipt: signFixtureReceipt({ challenge: ch, receiptId: 'rcpt-s47-live' }) });
  assert.equal(sub.ok, true);

  const st0 = await callTool('vg_gov_status');
  await callTool('vg_gov_record_correspondence', {
    projectId: st0.projectId,
    contractId: st0.contractId,
    revision: st0.revision,
    requirementId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    conditionId: 'UNIT',
    status: 'VALID',
    humanReviewed: true,
    review: { reviewer: 'Mohammad Rehan', mode: 'SCRIPTED_DEMO', decision: 'APPROVED', rationale: 'Fixture correspondence (not actual human sign-off)' },
  });
  await callTool('vg_gov_run_acceptance', { scriptPath: govScript, conditionId: 'UNIT' });

  const exportedEnv = await callTool('vg_gov_export_authenticated');
  const compRes = await callTool('vg_gov_complete');
  assert.equal(compRes.completed, true);
  assert.equal(compRes.reason, 'ALL_MANDATORY_CONDITIONS_VERIFIED');

  // Commit trusted checkpoint
  const cpRes = await callTool('vg_gov_commit_checkpoint', { allowFirstInitialization: true });
  assert.equal(cpRes.committed, true);

  // 4. Verify UI consistency with MCP across all panels
  await page.goto(`${uiBase}/?page=governance&apiBase=${encodeURIComponent(apiBase)}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-testid="gov-recursive-json"]')?.textContent?.includes('RECURSIVE_PROMOTION_ELIGIBLE'));
  const uiAuthText = await page.textContent('[data-testid="gov-auth-json"]');
  const uiIndText = await page.textContent('[data-testid="gov-ind-auth-json"]');
  const uiRecText = await page.textContent('[data-testid="gov-recursive-json"]');
  assert.ok(uiAuthText.includes('AUTHENTICATED_STATE_VERIFIED'));
  assert.ok(uiIndText.includes('INDEPENDENT_AUTHORIZATION_VALID'));
  assert.ok(uiRecText.includes('"actualPromoted": false'));
  assert.ok(!uiAuthText.includes(STATE_AUTH_KEY) && !uiIndText.includes('PRIVATE KEY'));

  // 5. Revise requirement -> verify collective invalidation AND historical snapshot MAC remains intact!
  await callTool('vg_gov_revise', {
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark',
  });
  const afterAuth = await callTool('vg_gov_auth_status');
  const afterInd = await callTool('vg_gov_independent_auth_status');
  const afterReg = await callTool('vg_gov_recursive_status');
  assert.equal(afterAuth.reason, 'AUTHENTICATED_STATE_REVISION_MISMATCH');
  assert.equal(afterInd.reason, 'INDEPENDENT_AUTHORIZATION_REQUIRED');
  assert.equal(afterReg.eligible, false);

  // Previously exported rev-1 envelope MUST still verify cryptographically (immutable snapshot)
  const histCheck = verifyStateEnvelope({ envelope: exportedEnv, stateAuthKey: STATE_AUTH_KEY, expectedProjectId: 'vg-s47-live' });
  assert.equal(histCheck.ok, true);

  // 6. Recover committed rev-1 checkpoint into a fresh service with ALL 6 startup flags disabled -> monotonic policy preservation
  const weakSvc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'unused',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: STATE_AUTH_KEY,
    operatorPublicKeyPem: opPubPem,
    requireSemanticCorrespondence: false,
    requireVerificationCoverage: false,
    requireAuthenticatedState: false,
    requireTrustedRecovery: false,
    requireIndependentAuthority: false,
    requireRecursiveGovernance: false,
    approvedScripts: [govScript],
  });
  weakSvc.recoverFromTrustedCheckpoint();
  assert.equal(weakSvc.semanticPolicy.requireSemanticCorrespondence, true);
  assert.equal(weakSvc.coveragePolicy.requireVerificationCoverage, true);
  assert.equal(weakSvc.authPolicy.requireAuthenticatedState, true);
  assert.equal(weakSvc.recoveryPolicy.requireTrustedRecovery, true);
  assert.equal(weakSvc.independentAuthorityPolicy.requireIndependentAuthority, true);
  assert.equal(weakSvc.recursiveGovernancePolicy.requireRecursiveGovernance, true);
  assert.equal(weakSvc.getRecursiveGovernanceStatus().actualPromoted, false);

  console.log(JSON.stringify({ ok: true, milestone: '4.7-B', mcpTools: tools.length, historicalEnvelopeMacIntact: true, allSixPoliciesPreservedOnRecovery: true, liveVerified: true }, null, 2));
} finally {
  await browser.close();
  await mcp.close();
  uiServer.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
