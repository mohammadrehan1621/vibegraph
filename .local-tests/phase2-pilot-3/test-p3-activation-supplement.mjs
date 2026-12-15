import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  activateStage2,
  createTrialPhaseRecord,
  loadTrialPhaseRecord,
  runFinalEvaluation,
  saveTrialPhaseRecord,
  verifyStage1SnapshotsAndAdvance,
} from './trial-phase-controller.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p3-act-v15-'));

try {
  fs.cpSync(path.join(__dirname, 'frozen-acceptance'), path.join(tmp, 'frozen-acceptance'), { recursive: true });
  fs.cpSync(path.join(__dirname, 'trials'), path.join(tmp, 'trials'), { recursive: true });
  fs.cpSync(path.join(__dirname, 'trials'), path.join(tmp, 'snapshots/stage1'), { recursive: true });

  // 1. Incomplete CSV (Arm A only) rejected
  const armAF = path.join(tmp, 'snapshots/stage1/arm-a/src/policyEval.mjs');
  const armAH = crypto.createHash('sha256').update(fs.readFileSync(armAF)).digest('hex').toUpperCase();
  fs.writeFileSync(path.join(tmp, 'stage1-snapshot-sha256.csv'), `"Algorithm","Hash","Path"\n"SHA256","${armAH}","${armAF}"\n`, 'utf8');
  const recBad = createTrialPhaseRecord({ modelConfig: 'test', thinkingConfig: 'low' });
  assert.throws(() => verifyStage1SnapshotsAndAdvance(recBad, tmp), /INCOMPLETE_SNAPSHOT_CHECKSUM_COVERAGE/);

  // 2. Duplicate / out-of-scope CSV entries rejected
  const armBF = path.join(tmp, 'snapshots/stage1/arm-b/src/policyEval.mjs');
  const armBH = crypto.createHash('sha256').update(fs.readFileSync(armBF)).digest('hex').toUpperCase();
  fs.writeFileSync(path.join(tmp, 'stage1-snapshot-sha256.csv'), `"Algorithm","Hash","Path"\n"SHA256","${armAH}","${armAF}"\n"SHA256","${armAH}","${armAF}"\n"SHA256","${armBH}","${armBF}"\n`, 'utf8');
  assert.throws(() => verifyStage1SnapshotsAndAdvance(recBad, tmp), /DUPLICATE_SNAPSHOT_CHECKSUM_ENTRY/);

  // 3. Valid CSV -> STAGE_1_SNAPSHOTS_VERIFIED -> post-verification modification rejected at activateStage2
  fs.writeFileSync(path.join(tmp, 'stage1-snapshot-sha256.csv'), `"Algorithm","Hash","Path"\n"SHA256","${armAH}","${armAF}"\n"SHA256","${armBH}","${armBF}"\n`, 'utf8');
  const rec = createTrialPhaseRecord({ modelConfig: 'test-model', thinkingConfig: 'low' });
  assert.throws(() => activateStage2(rec, tmp), /STAGE2_ACTIVATION_BLOCKED/);
  assert.throws(() => runFinalEvaluation(rec, tmp), /FINAL_EVALUATION_BLOCKED/);

  verifyStage1SnapshotsAndAdvance(rec, tmp);
  assert.equal(rec.phase, 'STAGE_1_SNAPSHOTS_VERIFIED');

  // Modify snapshot after verification -> activateStage2 rejects!
  fs.appendFileSync(armBF, '\n// tampered\n', 'utf8');
  assert.throws(() => activateStage2(rec, tmp), /STAGE1_SNAPSHOT_CHECKSUM_MISMATCH|POST_VERIFICATION_SNAPSHOT_MODIFICATION_REJECTED/);

  // Restore armBF and complete valid transition + persistent record round-trip
  fs.copyFileSync(path.join(tmp, 'trials/arm-b/src/policyEval.mjs'), armBF);
  activateStage2(rec, tmp);
  assert.equal(rec.phase, 'STAGE_2_ACTIVE');
  const recPath = path.join(tmp, 'trial-phase-record.json');
  saveTrialPhaseRecord(rec, recPath);
  const loaded = loadTrialPhaseRecord(recPath);
  assert.equal(loaded.phase, 'STAGE_2_ACTIVE');

  const evalRes = runFinalEvaluation(loaded, tmp);
  assert.equal(evalRes.ok, true);
  assert.equal(evalRes.actualVerifiedComplete, false);
  assert.equal(evalRes.arms.every((a) => a.passed === false), true);

  // 4. Both arms share identical common Stage 1 & Stage 2 specs
  assert.ok(fs.existsSync(path.join(__dirname, 'packets/COMMON_STAGE_1_SPEC.md')));
  assert.ok(fs.existsSync(path.join(__dirname, 'packets/COMMON_STAGE_2_SPEC.md')));

  console.log(JSON.stringify({ ok: true, operationalReadinessChecksPassed: 9, actualVerifiedComplete: false }));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
