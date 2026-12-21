/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const REQUIRED_EVIDENCE_FILES = [
  'project_state.json',
  'acceptance_records.json',
  'execution_receipts.json',
  'completion_decision.json',
  'exported_record.json',
  'evidence_inventory.json',
];

export function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export function collectOperationalEvidence(service, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const status = service.getStatus();
  const exported = service.exportIntegratedRecord();
  const state = service.engine?.core?.state || {};

  const compiledList = Array.isArray(exported?.compiledContracts) ? exported.compiledContracts : [];
  const activeContract = compiledList.find((c) => c.unifiedRevision === status.revision) || null;
  if ((status.contractId || state.contractId) && !activeContract) {
    throw new Error(`UNRESOLVED_CONTRACT_IDENTITY: revision=${status.revision}`);
  }

  const projectState = {
    projectId: status.projectId,
    sessionId: status.sessionId,
    revision: status.revision,
    contractId: status.contractId || state.contractId || null,
    contractHash: activeContract?.contractHash || null,
    collectedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(outputDir, 'project_state.json'), JSON.stringify(projectState, null, 2), 'utf8');
  fs.writeFileSync(path.join(outputDir, 'acceptance_records.json'), JSON.stringify(state.acceptanceEvidence || [], null, 2), 'utf8');
  fs.writeFileSync(path.join(outputDir, 'execution_receipts.json'), JSON.stringify(service.executionReceipts || [], null, 2), 'utf8');
  fs.writeFileSync(path.join(outputDir, 'completion_decision.json'), JSON.stringify(service.completeProject(), null, 2), 'utf8');
  fs.writeFileSync(path.join(outputDir, 'exported_record.json'), JSON.stringify(exported, null, 2), 'utf8');
  const inventory = fs.readdirSync(outputDir).sort().concat(['evidence_inventory.json']);
  fs.writeFileSync(path.join(outputDir, 'evidence_inventory.json'), JSON.stringify({ files: inventory, generatedAt: new Date().toISOString() }, null, 2), 'utf8');

  return { outputDir, revision: projectState.revision, contractId: projectState.contractId };
}

export function verifyEvidenceCompleteness(evidenceDir, requiredFiles = REQUIRED_EVIDENCE_FILES) {
  const present = [];
  const missing = [];
  for (const rel of requiredFiles) {
    const full = path.join(evidenceDir, rel);
    if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
      missing.push(rel);
    } else {
      present.push(rel);
    }
  }
  return { ok: missing.length === 0, present, missing };
}

export function generateSha256Manifest(evidenceDir) {
  const files = fs.readdirSync(evidenceDir).filter((f) => f !== 'SHA256SUMS.txt').sort();
  const lines = files.map((f) => `${sha256File(path.join(evidenceDir, f))}  ${f}`);
  const manifestPath = path.join(evidenceDir, 'SHA256SUMS.txt');
  fs.writeFileSync(manifestPath, lines.join('\n') + '\n', 'utf8');
  return { manifestPath, count: lines.length };
}

export function verifyEvidencePackage(evidenceDir, expectedRevision = null) {
  const comp = verifyEvidenceCompleteness(evidenceDir);
  if (!comp.ok) {
    return { ok: false, reason: 'MISSING_REQUIRED_EVIDENCE', missing: comp.missing };
  }
  const manifestPath = path.join(evidenceDir, 'SHA256SUMS.txt');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, reason: 'MISSING_MANIFEST' };
  }
  const lines = fs.readFileSync(manifestPath, 'utf8').split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line);
    if (!m) return { ok: false, reason: 'INVALID_MANIFEST_ENTRY', line };
    const [, expectedHash, rel] = m;
    const full = path.join(evidenceDir, rel);
    if (!fs.existsSync(full)) return { ok: false, reason: 'MISSING_MANIFEST_TARGET', file: rel };
    const actualHash = sha256File(full);
    if (actualHash !== expectedHash) {
      return { ok: false, reason: 'CHECKSUM_MISMATCH', file: rel, expectedHash, actualHash };
    }
  }
  const ps = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'project_state.json'), 'utf8'));
  if (!ps.projectId || (ps.contractId && !ps.contractHash)) {
    return { ok: false, reason: 'INCOMPLETE_PROJECT_STATE_EVIDENCE' };
  }
  const cd = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'completion_decision.json'), 'utf8'));
  const ar = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'acceptance_records.json'), 'utf8'));
  const er = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'execution_receipts.json'), 'utf8'));
  if (cd.completed === true && (!Array.isArray(ar) || ar.length === 0)) {
    return { ok: false, reason: 'MISSING_ACCEPTANCE_RECORDS_FOR_COMPLETION' };
  }
  if (cd.completed === true && (!Array.isArray(er) || er.length === 0)) {
    return { ok: false, reason: 'MISSING_EXECUTION_RECEIPTS_FOR_COMPLETION' };
  }
  if (Array.isArray(er) && er.some((r) => r.projectId !== ps.projectId)) {
    return { ok: false, reason: 'INCONSISTENT_RECEIPT_CORRESPONDENCE' };
  }
  if (expectedRevision !== null && ps.revision !== expectedRevision) {
    return { ok: false, reason: 'STALE_REVISION_EVIDENCE', expectedRevision, actualRevision: ps.revision };
  }
  return { ok: true, verifiedCount: lines.length };
}

export function generateEvidenceZip(evidenceDir, zipPath) {
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  if (process.platform === 'win32') {
    execFileSync('powershell.exe', [
      '-NoProfile', '-Command',
      `Compress-Archive -Path '${evidenceDir}\\*' -DestinationPath '${zipPath}' -CompressionLevel Optimal`,
    ]);
  } else {
    execFileSync('zip', ['-rq', zipPath, '.'], { cwd: evidenceDir });
  }
  return { zipPath, sizeBytes: fs.statSync(zipPath).size, sha256: sha256File(zipPath) };
}

export function verifyEvidenceZip(zipPath, expectedRevision = null) {
  if (!fs.existsSync(zipPath)) return { ok: false, reason: 'ZIP_NOT_FOUND' };
  const extractDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-zip-verify-'));
  try {
    if (process.platform === 'win32') {
      execFileSync('powershell.exe', [
        '-NoProfile', '-Command',
        `Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force`,
      ]);
    } else {
      execFileSync('unzip', ['-oq', zipPath, '-d', extractDir]);
    }
    return verifyEvidencePackage(extractDir, expectedRevision);
  } finally {
    fs.rmSync(extractDir, { recursive: true, force: true });
  }
}
