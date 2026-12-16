/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';
import { generateSha256Manifest } from './evidence-pipeline.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s33-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');
fs.writeFileSync(path.join(siteDir, 'styles.css'), 'body { color: #111; }', 'utf8');

const acceptRev1 = path.join(tmpDir, 'accept-rev1.mjs');
const acceptRev2 = path.join(tmpDir, 'accept-rev2.mjs');
fs.writeFileSync(acceptRev1, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const h = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'index.html'))}, 'utf8'); assert.ok(h.includes('<main>')); console.log('ACCEPT_REV1_OK');`, 'utf8');
fs.writeFileSync(acceptRev2, `import fs from 'node:fs'; import assert from 'node:assert/strict'; const c = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'styles.css'))}, 'utf8'); if (!c.includes('prefers-color-scheme: dark')) { console.error('ACCEPT_REV2_DARK_FAIL'); process.exit(2); } console.log('ACCEPT_REV2_DARK_OK');`, 'utf8');

const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1, acceptRev2],
});

const gates = [{ gateId: 'G1', title: 'Node Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
svc.initializeProject({ projectId: 'portfolio-s33', workspaceRoot: siteDir, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
svc.defineRequirement({ id: 'REQ-HERO-1', title: 'Hero', spec: 'Render <main>' });
svc.confirmNode({ nodeId: 'req-objective' });
svc.compileAndBind({ gateBindings: gates });
svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S33_REV1', mode: 'SCRIPTED_DEMO' });
svc.defineAcceptanceConditions([{ id: 'COND-HTML', requirementId: 'REQ-HERO-1', mandatory: true }]);
svc.executeAndRecordLocalAcceptance({ scriptPath: acceptRev1, conditionId: 'COND-HTML' });
assert.equal(svc.completeProject().completed, true);

// Revise to dark-mode, fail dark-mode acceptance, block completion, fix CSS, rerun, permit completion
svc.reviseRequirement({ unifiedReqId: 'REQ-HERO-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark' });
svc.confirmNode({ nodeId: 'req-objective' });
svc.compileAndBind({ gateBindings: gates });
svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S33_REV2', mode: 'SCRIPTED_DEMO' });
svc.defineAcceptanceConditions([
  { id: 'COND-HTML', requirementId: 'REQ-HERO-1', mandatory: true },
  { id: 'COND-DARK', requirementId: 'REQ-HERO-1', mandatory: true },
]);
svc.executeAndRecordLocalAcceptance({ scriptPath: acceptRev2, conditionId: 'COND-DARK' });
assert.equal(svc.completeProject().completed, false);

fs.writeFileSync(path.join(siteDir, 'styles.css'), '@media (prefers-color-scheme: dark) { body { color: #eee; } }', 'utf8');
svc.executeAndRecordLocalAcceptance({ scriptPath: acceptRev1, conditionId: 'COND-HTML' });
svc.executeAndRecordLocalAcceptance({ scriptPath: acceptRev2, conditionId: 'COND-DARK' });
assert.equal(svc.completeProject().completed, true);

// Package & verify evidence (including automatic consolidated ZIP)
const evOut = path.join(tmpDir, 'evidence_pkg');
const pkg = svc.packageEvidence(evOut);
assert.equal(pkg.verification.ok, true);
assert.equal(pkg.zipVerification.ok, true);
assert.ok(fs.existsSync(pkg.zip.zipPath) && pkg.zip.sizeBytes > 0 && pkg.zip.sha256.length === 64);
assert.equal(pkg.collected.revision, 2);

const accRecords = JSON.parse(fs.readFileSync(path.join(evOut, 'acceptance_records.json'), 'utf8'));
assert.equal(accRecords.length, 4, `Expected 4 acceptance records, got ${accRecords.length}`);
assert.equal(accRecords[0].passed, true);
assert.equal(accRecords[1].passed, false);
assert.equal(accRecords[2].passed, true);
assert.equal(accRecords[3].passed, true);

const ps = JSON.parse(fs.readFileSync(path.join(evOut, 'project_state.json'), 'utf8'));
assert.ok(typeof ps.contractHash === 'string' && ps.contractHash.length > 0, `Expected non-null contractHash, got ${ps.contractHash}`);

const receipts = JSON.parse(fs.readFileSync(path.join(evOut, 'execution_receipts.json'), 'utf8'));
assert.equal(receipts.length, 4, `Expected 4 execution receipts, got ${receipts.length}`);
assert.ok(receipts.every((r) => r.executionId && r.scriptSha256 && r.startedAt && r.finishedAt && typeof r.durationMs === 'number'));
assert.deepEqual(receipts.map((r) => r.passed), [true, false, true, true]);
assert.ok(receipts[0].stdout.includes('ACCEPT_REV1_OK') && receipts[0].exitCode === 0);
assert.ok(receipts[1].stderr.includes('ACCEPT_REV2_DARK_FAIL') && receipts[1].exitCode === 2);
assert.ok(receipts[3].stdout.includes('ACCEPT_REV2_DARK_OK') && receipts[3].exitCode === 0);

// Negative: empty execution_receipts.json with completed: true must be rejected
const emptyRecDir = path.join(tmpDir, 'empty_rec_pkg');
fs.cpSync(evOut, emptyRecDir, { recursive: true });
fs.writeFileSync(path.join(emptyRecDir, 'execution_receipts.json'), '[]', 'utf8');
generateSha256Manifest(emptyRecDir);
assert.equal(svc.verifyPackagedEvidence(emptyRecDir, 2).reason, 'MISSING_EXECUTION_RECEIPTS_FOR_COMPLETION');

// Export & restore preserves executionReceipts
const exported = svc.exportIntegratedRecord();
assert.equal(exported.executionReceipts.length, 4);
const svc2 = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u2.json'),
  authorityStatePath: path.join(tmpDir, 'a2.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1, acceptRev2],
});
svc2.restoreIntegratedRecord({ unifiedStatePath: path.join(tmpDir, 'u2.json'), authorityStatePath: path.join(tmpDir, 'a2.json'), exportedRecord: exported });
assert.equal(svc2.executionReceipts.length, 4);
const emptyDir = path.join(tmpDir, 'empty_acc_pkg');
fs.cpSync(evOut, emptyDir, { recursive: true });
fs.writeFileSync(path.join(emptyDir, 'acceptance_records.json'), '[]', 'utf8');
generateSha256Manifest(emptyDir);
assert.equal(svc.verifyPackagedEvidence(emptyDir, 2).reason, 'MISSING_ACCEPTANCE_RECORDS_FOR_COMPLETION');

// Controlled negative tests
// 1. Stale revision
assert.equal(svc.verifyPackagedEvidence(evOut, 1).reason, 'STALE_REVISION_EVIDENCE');
// 2. Modified evidence
const origState = fs.readFileSync(path.join(evOut, 'project_state.json'), 'utf8');
fs.writeFileSync(path.join(evOut, 'project_state.json'), origState + ' ', 'utf8');
assert.equal(svc.verifyPackagedEvidence(evOut, 2).reason, 'CHECKSUM_MISMATCH');
fs.writeFileSync(path.join(evOut, 'project_state.json'), origState, 'utf8');
// 3. Missing mandatory evidence
fs.unlinkSync(path.join(evOut, 'acceptance_records.json'));
assert.equal(svc.verifyPackagedEvidence(evOut, 2).reason, 'MISSING_REQUIRED_EVIDENCE');

console.log(JSON.stringify({
  ok: true,
  stage: '3.3',
  revision: pkg.collected.revision,
  verifiedFiles: pkg.verification.verifiedCount,
  negativeTestsPassed: ['STALE_REVISION_EVIDENCE', 'CHECKSUM_MISMATCH', 'MISSING_REQUIRED_EVIDENCE'],
  actualVerifiedComplete: false,
}, null, 2));
