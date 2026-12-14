/**
 * Zero-dependency configuration validation and deterministic diffing utilities.
 */

const SUPPORTED_TYPES = new Set(['string', 'number', 'boolean']);

/**
 * Checks whether a value is a non-null, non-array plain object.
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deep equality check for comparing configuration values.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
  }
  return false;
}

/**
 * Validates a configuration object against a schema.
 *
 * @param {Record<string, unknown>} config
 * @param {{ required?: string[], types?: Record<string, 'string' | 'number' | 'boolean'> }} schema
 * @param {{ strictKeys?: boolean }} [options]
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateConfig(config, schema, options = {}) {
  const errors = [];

  if (!isPlainObject(config)) {
    errors.push('config must be a non-null plain object');
  }
  if (!isPlainObject(schema)) {
    errors.push('schema must be a non-null plain object');
  }
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  if (schema.required !== undefined) {
    if (!Array.isArray(schema.required)) {
      errors.push('schema.required must be an array of strings');
    } else {
      for (const key of schema.required) {
        if (!Object.hasOwn(config, key) || config[key] === undefined) {
          errors.push(`Missing required key: ${key}`);
        }
      }
    }
  }

  if (schema.types !== undefined) {
    if (!isPlainObject(schema.types)) {
      errors.push('schema.types must be a plain object');
    } else {
      for (const [key, expectedType] of Object.entries(schema.types)) {
        if (!SUPPORTED_TYPES.has(expectedType)) {
          errors.push(`Unsupported schema type for "${key}": ${String(expectedType)}`);
          continue;
        }
        if (Object.hasOwn(config, key) && config[key] !== undefined) {
          const actual = config[key];
          const isValidType =
            expectedType === 'number'
              ? typeof actual === 'number' && !Number.isNaN(actual)
              : typeof actual === expectedType;
          if (!isValidType) {
            errors.push(`Invalid type for "${key}": expected ${expectedType}, got ${typeof actual}`);
          }
        }
      }
    }
  }

  if (options?.strictKeys === true) {
    const allowedKeys = isPlainObject(schema.types) ? schema.types : {};
    for (const key of Object.keys(config)) {
      if (!Object.hasOwn(allowedKeys, key)) {
        errors.push(`Unknown key not allowed in strictKeys mode: ${key}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Computes a deterministic diff between two configuration objects.
 *
 * @param {Record<string, unknown>} prevConfig
 * @param {Record<string, unknown>} nextConfig
 * @returns {{ added: string[], removed: string[], changed: string[] }}
 */
export function diffConfigs(prevConfig, nextConfig) {
  if (!isPlainObject(prevConfig)) {
    throw new TypeError('prevConfig must be a non-null plain object');
  }
  if (!isPlainObject(nextConfig)) {
    throw new TypeError('nextConfig must be a non-null plain object');
  }

  const added = [];
  const removed = [];
  const changed = [];

  const prevKeys = Object.keys(prevConfig);
  const nextKeys = Object.keys(nextConfig);

  for (const key of nextKeys) {
    if (!Object.hasOwn(prevConfig, key)) {
      added.push(key);
    } else if (!deepEqual(prevConfig[key], nextConfig[key])) {
      changed.push(key);
    }
  }

  for (const key of prevKeys) {
    if (!Object.hasOwn(nextConfig, key)) {
      removed.push(key);
    }
  }

  added.sort();
  removed.sort();
  changed.sort();

  return { added, removed, changed };
}
