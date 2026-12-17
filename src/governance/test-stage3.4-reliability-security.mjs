/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';
import { createGovernanceUiServer } from './ui-server.mjs';
import { generateSha256Manifest, sha256File } from './evidence-pipeline.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s34-rel-'));
const validScript = path.join(tmpDir, 'ok.mjs');
fs.writeFileSync(validScript, 'console.log("REL_OK");', 'utf8');

const svc = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [validScript],
});

// 1. Uninitialized state cannot complete
const uninitComplete = svc.completeProject();
assert.equal(uninitComplete.completed, false);
assert.equal(uninitComplete.reason, 'PROJECT_NOT_INITIALIZED');

// 2. Initialize & test unapproved script rejection
svc.initializeProject({ projectId: 'rel-proj', workspaceRoot: tmpDir, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
assert.throws(() => svc.executeAndRecordLocalAcceptance({ scriptPath: path.join(tmpDir, 'evil.mjs') }), /UNAPPROVED_ACCEPTANCE_SCRIPT/);

// 3. Approved script missing on disk
const missingApproved = path.join(tmpDir, 'missing.mjs');
svc.registerApprovedScript(missingApproved);
assert.throws(() => svc.executeAndRecordLocalAcceptance({ scriptPath: missingApproved }), /ACCEPTANCE_SCRIPT_NOT_FOUND/);

// 4. Repeated packaging preserves distinct historical directories/ZIPs with unchanged SHA-256
const pkg1 = svc.packageEvidence(path.join(tmpDir, 'pkg1'));
const pkg1HashBefore = pkg1.zip.sha256;
const pkg2 = svc.packageEvidence(path.join(tmpDir, 'pkg2'));
assert.equal(pkg1.zipVerification.ok, true);
assert.equal(pkg2.zipVerification.ok, true);
assert.ok(fs.existsSync(pkg1.zip.zipPath) && fs.existsSync(pkg2.zip.zipPath));
assert.equal(sha256File(pkg1.zip.zipPath), pkg1HashBefore);

// 4b. Failed restoration preserves existing valid authoritative state
const statusBeforeBadRestore = svc.getStatus();
assert.throws(() => svc.restoreIntegratedRecord({ unifiedStatePath: path.join(tmpDir, 'bad-u.json'), authorityStatePath: path.join(tmpDir, 'bad-a.json'), exportedRecord: null }));
assert.equal(svc.getStatus().projectId, statusBeforeBadRestore.projectId);

// 5. Inconsistent receipt correspondence rejected
const badRecDir = path.join(tmpDir, 'bad_rec');
fs.cpSync(path.join(tmpDir, 'pkg1'), badRecDir, { recursive: true });
fs.writeFileSync(path.join(badRecDir, 'execution_receipts.json'), JSON.stringify([{ projectId: 'OTHER_PROJ' }]), 'utf8');
generateSha256Manifest(badRecDir);
assert.equal(svc.verifyPackagedEvidence(badRecDir, 0).reason, 'INCONSISTENT_RECEIPT_CORRESPONDENCE');

// 6. Non-localhost CORS origin rejected with 403
const srv = createGovernanceUiServer(svc);
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const res = await fetch(`http://127.0.0.1:${port}/api/status`, { headers: { Origin: 'https://evil.example.com' } });
assert.equal(res.status, 403);
srv.close();

console.log(JSON.stringify({
  ok: true,
  milestone: '3.4-C',
  checksPassed: [
    'UNINITIALIZED_COMPLETION_REJECTED',
    'UNAPPROVED_SCRIPT_REJECTED',
    'MISSING_APPROVED_SCRIPT_REJECTED',
    'REPEATED_PACKAGING_PRESERVED',
    'HISTORICAL_SHA256_UNCHANGED',
    'FAILED_RESTORE_PRESERVED_STATE',
    'INCONSISTENT_RECEIPT_REJECTED',
    'NON_LOCALHOST_CORS_403',
  ],
  actualVerifiedComplete: false,
}, null, 2));
