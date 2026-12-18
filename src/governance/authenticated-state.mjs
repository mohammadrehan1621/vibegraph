/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import crypto from 'node:crypto';

export const ENVELOPE_VERSION = '1.0';

export function canonicalize(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalize(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
}

export function signStateEnvelope({ projectId, revision, sequence = 0, payload, stateAuthKey }) {
  if (!projectId || typeof revision !== 'number' || payload === undefined) {
    throw new Error('INVALID_ENVELOPE_INPUT');
  }
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    throw new Error('MISSING_STATE_AUTH_KEY');
  }
  const body = {
    version: ENVELOPE_VERSION,
    algorithm: 'HMAC-SHA256',
    projectId,
    revision,
    sequence,
    payload,
  };
  const mac = crypto.createHmac('sha256', stateAuthKey).update(canonicalize(body)).digest('hex');
  return { ...body, mac };
}

export function verifyStateEnvelope({ envelope, stateAuthKey, expectedProjectId = null }) {
  if (!envelope || typeof envelope !== 'object') {
    return { ok: false, reason: 'MALFORMED_ENVELOPE' };
  }
  if (envelope.version !== ENVELOPE_VERSION || envelope.algorithm !== 'HMAC-SHA256') {
    return { ok: false, reason: 'UNSUPPORTED_ENVELOPE_VERSION' };
  }
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    return { ok: false, reason: 'MISSING_STATE_AUTH_KEY' };
  }
  if (typeof envelope.mac !== 'string' || !/^[0-9a-f]{64}$/i.test(envelope.mac)) {
    return { ok: false, reason: 'MALFORMED_OR_MISSING_MAC' };
  }
  if (expectedProjectId && envelope.projectId !== expectedProjectId) {
    return { ok: false, reason: 'CROSS_PROJECT_SUBSTITUTION' };
  }
  const body = {
    version: envelope.version,
    algorithm: envelope.algorithm,
    projectId: envelope.projectId,
    revision: envelope.revision,
    sequence: envelope.sequence,
    payload: envelope.payload,
  };
  const expectedMac = crypto.createHmac('sha256', stateAuthKey).update(canonicalize(body)).digest();
  const actualMac = Buffer.from(envelope.mac, 'hex');
  if (expectedMac.length !== actualMac.length || !crypto.timingSafeEqual(expectedMac, actualMac)) {
    return { ok: false, reason: 'AUTHENTICATED_STATE_INVALID' };
  }
  return {
    ok: true,
    projectId: envelope.projectId,
    revision: envelope.revision,
    sequence: envelope.sequence,
  };
}
