/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { signStateEnvelope } from './authenticated-state.mjs';
import {
  atomicWriteJson,
  commitTrustedCheckpoint,
  computeEnvelopeDigest,
  evaluateRecoveryEligibility,
  recoverTrustedCheckpoint,
} from './trusted-recovery.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s44-b-'));
const KEY = 'stage4.4-milestone-b-key-0123456789abcdef';
const shaFile = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

try {
  const anchorPath = path.join(d, 'continuity-anchor.json');
  const checkpointPath = path.join(d, 'checkpoint.json');

  const env1 = signStateEnvelope({ projectId: 'proj-a', revision: 1, sequence: 1, payload: { step: 1 }, stateAuthKey: KEY });
  const env2 = signStateEnvelope({ projectId: 'proj-a', revision: 2, sequence: 2, payload: { step: 2 }, stateAuthKey: KEY });
  const env2Conflict = signStateEnvelope({ projectId: 'proj-a', revision: 2, sequence: 2, payload: { step: 999 }, stateAuthKey: KEY });
  const env3Uncommitted = signStateEnvelope({ projectId: 'proj-a', revision: 3, sequence: 3, payload: { step: 3 }, stateAuthKey: KEY });
  const envOtherProj = signStateEnvelope({ projectId: 'proj-b', revision: 2, sequence: 2, payload: { step: 2 }, stateAuthKey: KEY });

  // 1. Missing continuity anchor without allowFirstInitialization fails
  assert.throws(() => commitTrustedCheckpoint({ envelope: env1, anchorPath, checkpointPath, stateAuthKey: KEY }), /MISSING_CONTINUITY_ANCHOR/);

  // 2. First-time initialization + valid recovery
  const c1 = commitTrustedCheckpoint({ envelope: env1, anchorPath, checkpointPath, stateAuthKey: KEY, allowFirstInitialization: true });
  assert.equal(c1.committed, true);
  assert.equal(c1.idempotent, false);
  const r1 = recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey: KEY, expectedProjectId: 'proj-a' });
  assert.equal(r1.recovered, true);
  assert.equal(r1.status, 'IDEMPOTENT_COMMITTED_CHECKPOINT');

  // 3. Advance to rev 2, seq 2
  const c2 = commitTrustedCheckpoint({ envelope: env2, anchorPath, checkpointPath, stateAuthKey: KEY });
  assert.equal(c2.revision, 2);
  const anchorHashBefore = shaFile(anchorPath);
  const cpHashBefore = shaFile(c2.checkpointFile);

  // 4. Older authenticated checkpoint rejection
  assert.throws(() => commitTrustedCheckpoint({ envelope: env1, anchorPath, checkpointPath, stateAuthKey: KEY }), /STALE_OR_ROLLBACK_REJECTED/);
  const rOld = evaluateRecoveryEligibility({ envelope: env1, anchor: JSON.parse(fs.readFileSync(anchorPath, 'utf8')), stateAuthKey: KEY });
  assert.equal(rOld.eligible, false);
  assert.equal(rOld.reason, 'STALE_OR_ROLLBACK_REJECTED');

  // 5. Incorrect project identity
  assert.throws(() => commitTrustedCheckpoint({ envelope: envOtherProj, anchorPath, checkpointPath, stateAuthKey: KEY }), /CROSS_PROJECT_ANCHOR_MISMATCH/);

  // 6. Identical checkpoint idempotency
  const c2Idem = commitTrustedCheckpoint({ envelope: env2, anchorPath, checkpointPath, stateAuthKey: KEY });
  assert.equal(c2Idem.committed, true);
  assert.equal(c2Idem.idempotent, true);

  // 7. Conflicting checkpoint with identical revision and sequence
  assert.throws(() => commitTrustedCheckpoint({ envelope: env2Conflict, anchorPath, checkpointPath, stateAuthKey: KEY }), /CONFLICTING_CHECKPOINT_EQUIVOCATION/);
  const rConflict = evaluateRecoveryEligibility({ envelope: env2Conflict, anchor: JSON.parse(fs.readFileSync(anchorPath, 'utf8')), stateAuthKey: KEY });
  assert.equal(rConflict.eligible, false);
  assert.equal(rConflict.reason, 'CONFLICTING_CHECKPOINT_EQUIVOCATION');

  // 8. Uncommitted newer checkpoint is NOT implicitly accepted during recovery
  const rNew = evaluateRecoveryEligibility({ envelope: env3Uncommitted, anchor: JSON.parse(fs.readFileSync(anchorPath, 'utf8')), stateAuthKey: KEY });
  assert.equal(rNew.eligible, false);
  assert.equal(rNew.reason, 'UNCOMMITTED_NEWER_CHECKPOINT');

  // 9. Missing authentication key
  assert.equal(recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey: '' }).reason, 'MISSING_STATE_AUTH_KEY');

  // 10. Preservation of previously committed state after rejection
  assert.equal(shaFile(anchorPath), anchorHashBefore);
  assert.equal(shaFile(c2.checkpointFile), cpHashBefore);

  // 11. Interrupted or failed checkpoint persistence (simulated crash before anchor write)
  // B-IR-001: Previous committed checkpoint (rev 2) MUST still be recovered!
  assert.throws(() => commitTrustedCheckpoint({
    envelope: env3Uncommitted,
    anchorPath,
    checkpointPath,
    stateAuthKey: KEY,
    writeFn: (targetPath, data) => {
      if (targetPath === anchorPath) throw new Error('SIMULATED_IO_FAILURE');
      atomicWriteJson(targetPath, data);
    },
  }), /SIMULATED_IO_FAILURE/);
  const rAfterCrash = recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey: KEY });
  assert.equal(rAfterCrash.recovered, true);
  assert.equal(rAfterCrash.envelope.revision, 2);

  // 12. Corrupted checkpoint & corrupted anchor
  const committedCpPath = JSON.parse(fs.readFileSync(anchorPath, 'utf8')).checkpointFile;
  fs.writeFileSync(committedCpPath, '{bad-json', 'utf8');
  assert.equal(recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey: KEY }).reason, 'CORRUPTED_CHECKPOINT');

  // B-IR-002: Idempotent commit must fail when committed checkpoint is corrupted/unavailable
  assert.throws(() => commitTrustedCheckpoint({ envelope: env2, anchorPath, checkpointPath, stateAuthKey: KEY }), /COMMITTED_CHECKPOINT_UNAVAILABLE/);

  // B-IR-003: Global sequence monotonicity across advancing revisions (decreasing & repeated sequence)
  fs.writeFileSync(committedCpPath, JSON.stringify(env2, null, 2), 'utf8');
  const env3SeqRegress = signStateEnvelope({ projectId: 'proj-a', revision: 3, sequence: 1, payload: { step: 3 }, stateAuthKey: KEY });
  const env3SeqRepeat = signStateEnvelope({ projectId: 'proj-a', revision: 3, sequence: 2, payload: { step: 3 }, stateAuthKey: KEY });
  assert.throws(() => commitTrustedCheckpoint({ envelope: env3SeqRegress, anchorPath, checkpointPath, stateAuthKey: KEY }), /SEQUENCE_REGRESSION_REJECTED/);
  assert.throws(() => commitTrustedCheckpoint({ envelope: env3SeqRepeat, anchorPath, checkpointPath, stateAuthKey: KEY }), /SEQUENCE_REGRESSION_REJECTED/);

  // B-IR-004: Modified/unauthenticated anchor rejection
  const tamperedAnchor = JSON.parse(fs.readFileSync(anchorPath, 'utf8'));
  tamperedAnchor.sequence = 99;
  fs.writeFileSync(anchorPath, JSON.stringify(tamperedAnchor, null, 2), 'utf8');
  assert.equal(recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey: KEY }).reason, 'ANCHOR_MAC_MISMATCH');

  // B-IR-004: Missing-anchor initialization rejected when existing checkpoint data exists
  fs.unlinkSync(anchorPath);
  assert.throws(() => commitTrustedCheckpoint({ envelope: env1, anchorPath, checkpointPath, stateAuthKey: KEY, allowFirstInitialization: true }), /EXISTING_CHECKPOINT_WITHOUT_ANCHOR/);

  // Corrupted anchor
  fs.writeFileSync(anchorPath, '{bad-json', 'utf8');
  assert.equal(recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey: KEY }).reason, 'CORRUPTED_CONTINUITY_ANCHOR');

  console.log(JSON.stringify({ ok: true, milestone: '4.4-B-corrective', fixturesPassed: 18, digestSample: computeEnvelopeDigest(env2).slice(0, 16) }, null, 2));
} finally {
  fs.rmSync(d, { recursive: true, force: true });
}
