/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import crypto from 'node:crypto';

export const ENVELOPE_VERSION = '1.0';
const ALLOWED_ENVELOPE_KEYS = new Set(['version', 'algorithm', 'projectId', 'revision', 'sequence', 'payload', 'mac']);

export function assertSupportedJsonValue(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('UNSUPPORTED_NON_FINITE_NUMBER');
    return;
  }
  if (Array.isArray(value)) {
    if (Object.getOwnPropertySymbols(value).length > 0) throw new Error('UNSUPPORTED_SYMBOL_PROPERTY');
    for (const k of Object.getOwnPropertyNames(value)) {
      if (k === 'length') continue;
      if (!/^(0|[1-9]\d*)$/.test(k) || Number(k) >= 4294967295) {
        throw new Error('UNSUPPORTED_ARRAY_PROPERTY');
      }
      const desc = Object.getOwnPropertyDescriptor(value, k);
      if (desc && ('get' in desc || 'set' in desc)) throw new Error('UNSUPPORTED_ACCESSOR_PROPERTY');
    }
    for (const item of value) assertSupportedJsonValue(item);
    return;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new Error('UNSUPPORTED_NON_PLAIN_OBJECT');
    }
    if (Object.getOwnPropertySymbols(value).length > 0) throw new Error('UNSUPPORTED_SYMBOL_PROPERTY');
    const ownNames = Object.getOwnPropertyNames(value);
    const enumKeys = Object.keys(value);
    if (ownNames.length !== enumKeys.length) throw new Error('UNSUPPORTED_NON_ENUMERABLE_PROPERTY');
    for (const k of enumKeys) {
      const desc = Object.getOwnPropertyDescriptor(value, k);
      if (desc && ('get' in desc || 'set' in desc)) throw new Error('UNSUPPORTED_ACCESSOR_PROPERTY');
      assertSupportedJsonValue(value[k]);
    }
    return;
  }
  throw new Error(`UNSUPPORTED_VALUE_TYPE:${typeof value}`);
}

export function canonicalize(value) {
  assertSupportedJsonValue(value);
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalize(v)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
}

function validateMetadata(projectId, revision, sequence) {
  if (typeof projectId !== 'string' || projectId.trim().length === 0) return 'INVALID_PROJECT_ID';
  if (!Number.isSafeInteger(revision) || revision < 0) return 'INVALID_REVISION';
  if (!Number.isSafeInteger(sequence) || sequence < 0) return 'INVALID_SEQUENCE';
  return null;
}

export function signStateEnvelope({ projectId, revision, sequence = 0, payload, stateAuthKey }) {
  const metaErr = validateMetadata(projectId, revision, sequence);
  if (metaErr) throw new Error(metaErr);
  if (payload === undefined) throw new Error('INVALID_ENVELOPE_INPUT');
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    throw new Error('MISSING_STATE_AUTH_KEY');
  }
  assertSupportedJsonValue(payload);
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
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return { ok: false, reason: 'MALFORMED_ENVELOPE' };
  }
  if (Object.getOwnPropertySymbols(envelope).length > 0) {
    return { ok: false, reason: 'UNSUPPORTED_SYMBOL_PROPERTY' };
  }
  for (const k of Object.getOwnPropertyNames(envelope)) {
    if (!ALLOWED_ENVELOPE_KEYS.has(k)) {
      return { ok: false, reason: 'UNDECLARED_ENVELOPE_FIELD', field: k };
    }
  }
  if (envelope.version !== ENVELOPE_VERSION || envelope.algorithm !== 'HMAC-SHA256') {
    return { ok: false, reason: 'UNSUPPORTED_ENVELOPE_VERSION' };
  }
  const metaErr = validateMetadata(envelope.projectId, envelope.revision, envelope.sequence);
  if (metaErr) return { ok: false, reason: metaErr };
  if (typeof stateAuthKey !== 'string' || stateAuthKey.length === 0) {
    return { ok: false, reason: 'MISSING_STATE_AUTH_KEY' };
  }
  if (typeof envelope.mac !== 'string' || !/^[0-9a-f]{64}$/i.test(envelope.mac)) {
    return { ok: false, reason: 'MALFORMED_OR_MISSING_MAC' };
  }
  if (expectedProjectId && envelope.projectId !== expectedProjectId) {
    return { ok: false, reason: 'CROSS_PROJECT_SUBSTITUTION' };
  }
  try {
    assertSupportedJsonValue(envelope.payload);
  } catch (err) {
    return { ok: false, reason: err.message };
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
