/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalize, verifyStateEnvelope } from './authenticated-state.mjs';

export const ANCHOR_VERSION = '1.0';
const ANCHOR_DOMAIN = 'vibegraph-continuity-anchor-v1';

export function computeEnvelopeDigest(envelope) {
  return crypto.createHash('sha256').update(canonicalize(envelope)).digest('hex');
}

export function getDigestCheckpointPath(checkpointPath, digest) {
  return `${checkpointPath}.${digest}.json`;
}

function computeAnchorMac(anchorBody, stateAuthKey) {
  const derivedKey = crypto.createHmac('sha256', stateAuthKey).update(ANCHOR_DOMAIN).digest();
  return crypto.createHmac('sha256', derivedKey).update(canonicalize(anchorBody)).digest('hex');
}

export function signContinuityAnchor({ projectId, revision, sequence, envelopeDigest, checkpointFile }, stateAuthKey) {
  const body = {
    version: ANCHOR_VERSION,
    projectId,
    revision,
    sequence,
    envelopeDigest,
    checkpointFile,
  };
  return { ...body, mac: computeAnchorMac(body, stateAuthKey) };
}

export function verifyContinuityAnchor(anchor, stateAuthKey) {
  if (
    !anchor ||
    typeof anchor !== 'object' ||
    Array.isArray(anchor) ||
    anchor.version !== ANCHOR_VERSION ||
    typeof anchor.projectId !== 'string' ||
    anchor.projectId.trim().length === 0 ||
    !Number.isSafeInteger(anchor.revision) || anchor.revision < 0 ||
    !Number.isSafeInteger(anchor.sequence) || anchor.sequence < 0 ||
    typeof anchor.envelopeDigest !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(anchor.envelopeDigest) ||
    typeof anchor.checkpointFile !== 'string' ||
    typeof anchor.mac !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(anchor.mac)
  ) {
    return { ok: false, reason: 'INVALID_CONTINUITY_ANCHOR' };
  }
  const body = {
    version: anchor.version,
    projectId: anchor.projectId,
    revision: anchor.revision,
    sequence: anchor.sequence,
    envelopeDigest: anchor.envelopeDigest,
    checkpointFile: anchor.checkpointFile,
  };
  const expected = computeAnchorMac(body, stateAuthKey);
  const a = Buffer.from(anchor.mac, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'ANCHOR_MAC_MISMATCH' };
  }
  return { ok: true };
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

export function evaluateRecoveryEligibility({ envelope, anchor, stateAuthKey, expectedProjectId = null }) {
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    return { eligible: false, reason: 'MISSING_STATE_AUTH_KEY' };
  }
  const anchorCheck = verifyContinuityAnchor(anchor, stateAuthKey);
  if (!anchorCheck.ok) {
    return { eligible: false, reason: anchorCheck.reason };
  }
  const v = verifyStateEnvelope({ envelope, stateAuthKey, expectedProjectId });
  if (!v.ok) {
    return { eligible: false, reason: v.reason };
  }
  if (anchor.projectId !== envelope.projectId) {
    return { eligible: false, reason: 'CROSS_PROJECT_ANCHOR_MISMATCH' };
  }
  const digest = computeEnvelopeDigest(envelope);
  if (envelope.revision === anchor.revision && envelope.sequence === anchor.sequence) {
    if (digest !== anchor.envelopeDigest) {
      return { eligible: false, reason: 'CONFLICTING_CHECKPOINT_EQUIVOCATION', digest };
    }
    return { eligible: true, status: 'IDEMPOTENT_COMMITTED_CHECKPOINT', digest };
  }
  if (envelope.revision < anchor.revision || envelope.sequence < anchor.sequence) {
    return { eligible: false, reason: 'STALE_OR_ROLLBACK_REJECTED', digest };
  }
  if (envelope.sequence === anchor.sequence) {
    return { eligible: false, reason: 'SEQUENCE_REGRESSION_REJECTED', digest };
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
    const cpDir = path.dirname(checkpointPath);
    const cpBase = path.basename(checkpointPath);
    const hasExisting = fs.existsSync(checkpointPath) || (
      fs.existsSync(cpDir) &&
      fs.readdirSync(cpDir).some((f) => f.startsWith(`${cpBase}.`) && f.endsWith('.json'))
    );
    if (hasExisting) {
      throw new Error('EXISTING_CHECKPOINT_WITHOUT_ANCHOR');
    }
  } else {
    const anchor = existing.data;
    const anchorCheck = verifyContinuityAnchor(anchor, stateAuthKey);
    if (!anchorCheck.ok) {
      throw new Error(anchorCheck.reason);
    }
    if (anchor.projectId !== envelope.projectId) {
      throw new Error('CROSS_PROJECT_ANCHOR_MISMATCH');
    }
    if (envelope.revision === anchor.revision && envelope.sequence === anchor.sequence) {
      if (digest !== anchor.envelopeDigest) {
        throw new Error('CONFLICTING_CHECKPOINT_EQUIVOCATION');
      }
      const committedCp = readJsonStrict(anchor.checkpointFile);
      if (!committedCp.ok || computeEnvelopeDigest(committedCp.data) !== anchor.envelopeDigest) {
        throw new Error('COMMITTED_CHECKPOINT_UNAVAILABLE');
      }
      return { committed: true, idempotent: true, revision: envelope.revision, sequence: envelope.sequence, envelopeDigest: digest };
    }
    if (envelope.revision < anchor.revision || envelope.sequence <= anchor.sequence) {
      throw new Error(envelope.revision > anchor.revision ? 'SEQUENCE_REGRESSION_REJECTED' : 'STALE_OR_ROLLBACK_REJECTED');
    }
  }

  const digestPath = getDigestCheckpointPath(checkpointPath, digest);
  const nextAnchor = signContinuityAnchor({
    projectId: envelope.projectId,
    revision: envelope.revision,
    sequence: envelope.sequence,
    envelopeDigest: digest,
    checkpointFile: digestPath,
  }, stateAuthKey);

  writeFn(digestPath, envelope);
  writeFn(anchorPath, nextAnchor);
  return { committed: true, idempotent: false, ...nextAnchor };
}

export function recoverTrustedCheckpoint({ anchorPath, checkpointPath, stateAuthKey, expectedProjectId = null }) {
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    return { recovered: false, reason: 'MISSING_STATE_AUTH_KEY' };
  }
  const anchorRes = readJsonStrict(anchorPath);
  if (!anchorRes.ok) {
    return { recovered: false, reason: anchorRes.reason === 'FILE_NOT_FOUND' ? 'MISSING_CONTINUITY_ANCHOR' : 'CORRUPTED_CONTINUITY_ANCHOR' };
  }
  const anchorCheck = verifyContinuityAnchor(anchorRes.data, stateAuthKey);
  if (!anchorCheck.ok) {
    return { recovered: false, reason: anchorCheck.reason };
  }
  const targetCp = anchorRes.data.checkpointFile || checkpointPath;
  const cpRes = readJsonStrict(targetCp);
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
