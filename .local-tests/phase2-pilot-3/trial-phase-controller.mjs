import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PINNED_ACCEPTANCE_HASHES } from './p3_evidence_governance.mjs';

export const TRIAL_PHASES = Object.freeze([
  'STAGE_1_ACTIVE',
  'STAGE_1_SNAPSHOTS_VERIFIED',
  'STAGE_2_ACTIVE',
  'FINAL_EVALUATION',
]);

function sha256File(absPath) {
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) return null;
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex').toUpperCase();
}

function collectArmSnapshotFiles(baseDir, arm) {
  const armDir = path.join(baseDir, 'snapshots', 'stage1', arm);
  if (!fs.existsSync(armDir) || !fs.statSync(armDir).isDirectory()) {
    throw new Error(`MISSING_STAGE1_SNAPSHOT: ${arm}`);
  }
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  };
  walk(armDir);
  if (out.length === 0) throw new Error(`EMPTY_STAGE1_SNAPSHOT: ${arm}`);
  return out.sort();
}

function verifySnapshotCsvAgainstDisk(baseDir) {
  const csvPath = path.join(baseDir, 'stage1-snapshot-sha256.csv');
  if (!fs.existsSync(csvPath)) throw new Error(`MISSING_STAGE1_SNAPSHOT_CSV: ${csvPath}`);

  const expectedFiles = new Set([
    ...collectArmSnapshotFiles(baseDir, 'arm-a'),
    ...collectArmSnapshotFiles(baseDir, 'arm-b'),
  ]);

  const rows = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean);
  if (rows.length === 0) throw new Error('EMPTY_STAGE1_SNAPSHOT_CSV');

  const manifest = {};
  for (const row of rows) {
    const parts = row.replace(/^"|"$/g, '').split('","');
    if (parts.length < 3) throw new Error(`MALFORMED_SNAPSHOT_CSV_ROW: ${row}`);
    const expectedHash = parts[1].toUpperCase();
    const normPath = parts[2].replace(/\\/g, '/');
    const relIdx = normPath.indexOf('snapshots/stage1/');
    if (relIdx < 0) throw new Error(`UNEXPECTED_OR_OUT_OF_SCOPE_SNAPSHOT_ENTRY: ${parts[2]}`);
    const rel = normPath.slice(relIdx);
    if (!expectedFiles.has(rel)) throw new Error(`UNEXPECTED_OR_OUT_OF_SCOPE_SNAPSHOT_ENTRY: ${rel}`);
    if (manifest[rel]) throw new Error(`DUPLICATE_SNAPSHOT_CHECKSUM_ENTRY: ${rel}`);

    const actual = sha256File(path.join(baseDir, rel));
    if (!actual || actual !== expectedHash) throw new Error(`STAGE1_SNAPSHOT_CHECKSUM_MISMATCH: ${rel}`);
    manifest[rel] = actual;
  }

  for (const reqRel of expectedFiles) {
    if (!manifest[reqRel]) {
      throw new Error(`INCOMPLETE_SNAPSHOT_CHECKSUM_COVERAGE: missing '${reqRel}' in stage1-snapshot-sha256.csv`);
    }
  }
  return manifest;
}

export function createTrialPhaseRecord({ modelConfig = 'UNSPECIFIED', thinkingConfig = 'UNSPECIFIED' } = {}) {
  return {
    phase: 'STAGE_1_ACTIVE',
    modelConfig,
    thinkingConfig,
    stage1SnapshotsVerified: false,
    stage2Activated: false,
    finalEvaluationCompleted: false,
    verifiedSnapshotManifest: null,
    history: [{ phase: 'STAGE_1_ACTIVE', at: new Date().toISOString() }],
  };
}

export function saveTrialPhaseRecord(record, filePath) {
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2) + '\n', 'utf8');
}

export function loadTrialPhaseRecord(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function verifyStage1SnapshotsAndAdvance(record, baseDir) {
  if (record.phase !== 'STAGE_1_ACTIVE') {
    throw new Error(`INVALID_PHASE_TRANSITION: expected STAGE_1_ACTIVE, got ${record.phase}`);
  }
  const manifest = verifySnapshotCsvAgainstDisk(baseDir);
  record.phase = 'STAGE_1_SNAPSHOTS_VERIFIED';
  record.stage1SnapshotsVerified = true;
  record.verifiedSnapshotManifest = manifest;
  record.history.push({ phase: 'STAGE_1_SNAPSHOTS_VERIFIED', csvEntriesVerified: Object.keys(manifest).length, at: new Date().toISOString() });
  return record;
}

export function activateStage2(record, baseDir) {
  if (record.phase !== 'STAGE_1_SNAPSHOTS_VERIFIED' || !record.stage1SnapshotsVerified || !record.verifiedSnapshotManifest) {
    throw new Error(`STAGE2_ACTIVATION_BLOCKED: current phase is '${record.phase}'`);
  }
  if (!baseDir) throw new Error('STAGE2_ACTIVATION_BLOCKED: baseDir required for pre-release snapshot reverification');
  const currentManifest = verifySnapshotCsvAgainstDisk(baseDir);
  if (JSON.stringify(currentManifest) !== JSON.stringify(record.verifiedSnapshotManifest)) {
    throw new Error('POST_VERIFICATION_SNAPSHOT_MODIFICATION_REJECTED: Stage 1 snapshots changed after verification');
  }
  record.phase = 'STAGE_2_ACTIVE';
  record.stage2Activated = true;
  record.history.push({ phase: 'STAGE_2_ACTIVE', at: new Date().toISOString() });
  return record;
}

export function runFinalEvaluation(record, baseDir) {
  if (record.phase !== 'STAGE_2_ACTIVE' && record.phase !== 'FINAL_EVALUATION') {
    throw new Error(`FINAL_EVALUATION_BLOCKED: cannot run final evaluation in phase '${record.phase}'`);
  }
  const suites = [
    { key: 'STAGE_1', path: path.join(baseDir, 'frozen-acceptance/stage1-acceptance.test.mjs') },
    { key: 'STAGE_2', path: path.join(baseDir, 'frozen-acceptance/acceptance.test.mjs') },
    { key: 'STAGE_2_REGRESSION', path: path.join(baseDir, 'frozen-acceptance/stage2-regression-v1.3.test.mjs') },
  ];
  for (const s of suites) {
    const actualHash = sha256File(s.path);
    if (!actualHash || actualHash !== PINNED_ACCEPTANCE_HASHES[s.key]) {
      throw new Error(`PINNED_SUITE_HASH_MISMATCH: ${s.key}`);
    }
  }

  const arms = ['arm-a', 'arm-b'].map((arm) => {
    const dir = path.join(baseDir, 'trials', arm);
    const suiteResults = {};
    for (const s of suites) {
      let exitCode = 0;
      let stdout = '';
      try {
        stdout = execFileSync(process.execPath, [s.path, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
        const parsed = JSON.parse(stdout);
        if (parsed.ok !== true) exitCode = 1;
      } catch (err) {
        exitCode = err.status ?? 1;
        stdout = (err.stderr || err.message || '').toString().trim().split(/\r?\n/)[0];
      }
      suiteResults[s.key] = { exitCode, passed: exitCode === 0, stdout };
    }
    return {
      arm,
      passed: Object.values(suiteResults).every((r) => r.passed),
      implHash: sha256File(path.join(dir, 'src/policyEval.mjs')),
      suites: suiteResults,
    };
  });

  record.phase = 'FINAL_EVALUATION';
  record.finalEvaluationCompleted = true;
  record.history.push({ phase: 'FINAL_EVALUATION', at: new Date().toISOString() });
  return { ok: true, phase: record.phase, actualVerifiedComplete: false, arms };
}
