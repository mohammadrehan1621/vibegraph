/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalize, verifyStateEnvelope } from './authenticated-state.mjs';

export function computeEnvelopeDigest(envelope) {
  return crypto.createHash('sha256').update(canonicalize(envelope)).digest('hex');
}

export function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.tmp.${process.pid}.${Date.now()}`);
  const payload = JSON.stringify(data, null, 2);
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'w');
    fs.writeFileSync(fd, payload, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

export function readJsonStrict(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'FILE_NOT_FOUND' };
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, reason: 'CORRUPTED_JSON' };
  }
}

function isValidAnchor(anchor) {
  return Boolean(
    anchor &&
    typeof anchor === 'object' &&
    !Array.isArray(anchor) &&
    typeof anchor.projectId === 'string' &&
    anchor.projectId.trim().length > 0 &&
    Number.isSafeInteger(anchor.revision) && anchor.revision >= 0 &&
    Number.isSafeInteger(anchor.sequence) && anchor.sequence >= 0 &&
    typeof anchor.envelopeDigest === 'string' &&
    /^[0-9a-f]{64}$/i.test(anchor.envelopeDigest)
  );
}

function compareMonotonic(aRev, aSeq, bRev, bSeq) {
  if (aRev !== bRev) return aRev < bRev ? -1 : 1;
  if (aSeq !== bSeq) return aSeq < bSeq ? -1 : 1;
  return 0;
}

export function evaluateRecoveryEligibility({ envelope, anchor, stateAuthKey, expectedProjectId = null }) {
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    return { eligible: false, reason: 'MISSING_STATE_AUTH_KEY' };
  }
  if (!isValidAnchor(anchor)) {
    return { eligible: false, reason: 'INVALID_CONTINUITY_ANCHOR' };
  }
  const v = verifyStateEnvelope({ envelope, stateAuthKey, expectedProjectId });
  if (!v.ok) {
    return { eligible: false, reason: v.reason };
  }
  if (anchor.projectId !== envelope.projectId) {
    return { eligible: false, reason: 'CROSS_PROJECT_ANCHOR_MISMATCH' };
  }
  const digest = computeEnvelopeDigest(envelope);
  const cmp = compareMonotonic(envelope.revision, envelope.sequence, anchor.revision, anchor.sequence);
  if (cmp < 0) {
    return { eligible: false, reason: 'STALE_OR_ROLLBACK_REJECTED', digest };
  }
  if (cmp === 0) {
    if (digest !== anchor.envelopeDigest) {
      return { eligible: false, reason: 'CONFLICTING_CHECKPOINT_EQUIVOCATION', digest };
    }
    return { eligible: true, status: 'IDEMPOTENT_COMMITTED_CHECKPOINT', digest };
  }
  return { eligible: false, reason: 'UNCOMMITTED_NEWER_CHECKPOINT', digest };
}

export function commitTrustedCheckpoint({
  envelope,
  anchorPath,
  checkpointPath,
  stateAuthKey,
  expectedProjectId = null,
  allowFirstInitialization = false,
  writeFn = atomicWriteJson,
}) {
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    throw new Error('MISSING_STATE_AUTH_KEY');
  }
  const v = verifyStateEnvelope({ envelope, stateAuthKey, expectedProjectId });
  if (!v.ok) {
    throw new Error(`CHECKPOINT_REJECTED:${v.reason}`);
  }
  const digest = computeEnvelopeDigest(envelope);
  const existing = readJsonStrict(anchorPath);
  if (!existing.ok) {
    if (existing.reason === 'CORRUPTED_JSON') {
      throw new Error('CORRUPTED_CONTINUITY_ANCHOR');
    }
    if (!allowFirstInitialization) {
      throw new Error('MISSING_CONTINUITY_ANCHOR');
    }
  } else {
    const anchor = existing.data;
    if (!isValidAnchor(anchor)) {
      throw new Error('INVALID_CONTINUITY_ANCHOR');
    }
    if (anchor.projectId !== envelope.projectId) {
      throw new Error('CROSS_PROJECT_ANCHOR_MISMATCH');
    }
    const cmp = compareMonotonic(envelope.revision, envelope.sequence, anchor.revision, anchor.sequence);
    if (cmp < 0) {
      throw new Error('STALE_OR_ROLLBACK_REJECTED');
    }
    if (cmp === 0) {
      if (digest !== anchor.envelopeDigest) {
        throw new Error('CONFLICTING_CHECKPOINT_EQUIVOCATION');
      }
      return { committed: true, idempotent: true, revision: envelope.revision, sequence: envelope.sequence, envelopeDigest: digest };
    }
  }

  const nextAnchor = {
    projectId: envelope.projectId,
    revision: envelope.revision,
    sequence: envelope.sequence,
    envelopeDigest: digest,
  };
  writeFn(checkpointPath, envelope);
  writeFn(anchorPath, nextAnchor);
  return { committed: true, idempotent: false, ...nextAnchor };
}

export function recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey, expectedProjectId = null }) {
  const anchorRes = readJsonStrict(anchorPath);
  if (!anchorRes.ok) {
    return { recovered: false, reason: anchorRes.reason === 'FILE_NOT_FOUND' ? 'MISSING_CONTINUITY_ANCHOR' : 'CORRUPTED_CONTINUITY_ANCHOR' };
  }
  const cpRes = readJsonStrict(checkpointPath);
  if (!cpRes.ok) {
    return { recovered: false, reason: cpRes.reason === 'FILE_NOT_FOUND' ? 'MISSING_CHECKPOINT' : 'CORRUPTED_CHECKPOINT' };
  }
  const evalRes = evaluateRecoveryEligibility({
    envelope: cpRes.data,
    anchor: anchorRes.data,
    stateAuthKey,
    expectedProjectId,
  });
  if (!evalRes.eligible) {
    return { recovered: false, reason: evalRes.reason };
  }
  return { recovered: true, status: evalRes.status, envelope: cpRes.data, anchor: anchorRes.data, envelopeDigest: evalRes.digest };
}
