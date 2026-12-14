function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const SUPPORTED_TYPES = new Set(['string', 'number', 'boolean']);

/**
 * Validates a configuration object against a schema.
 * @param {Record<string, unknown>} config
 * @param {{ required?: string[], types?: Record<string, 'string' | 'number' | 'boolean'> }} schema
 * @param {{ strictKeys?: boolean }} [options]
 * @returns {true}
 */
export function validateConfig(config, schema, options = {}) {
  if (!isPlainObject(config)) {
    throw new TypeError('config must be a non-null plain object');
  }
  if (!isPlainObject(schema)) {
    throw new TypeError('schema must be a non-null plain object');
  }

  const required = Array.isArray(schema.required) ? schema.required : [];
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(config, key) || config[key] === undefined) {
      throw new Error(`Missing required key: ${key}`);
    }
  }

  const types = isPlainObject(schema.types) ? schema.types : {};
  if (options && options.strictKeys === true) {
    for (const key of Object.keys(config)) {
      if (!Object.prototype.hasOwnProperty.call(types, key)) {
        throw new Error(`Unknown key "${key}" is not declared in schema.types`);
      }
    }
  }

  for (const [key, expectedType] of Object.entries(types)) {
    if (!Object.prototype.hasOwnProperty.call(config, key) || config[key] === undefined) {
      continue;
    }
    if (!SUPPORTED_TYPES.has(expectedType)) {
      throw new TypeError(`Unsupported schema type "${expectedType}" for key: ${key}`);
    }
    const actualValue = config[key];
    const actualType = typeof actualValue;
    if (actualType !== expectedType || (expectedType === 'number' && Number.isNaN(actualValue))) {
      throw new TypeError(`Invalid type for "${key}": expected ${expectedType}, got ${actualType}`);
    }
  }

  return true;
}

/**
 * Computes a deterministic diff between two configuration objects.
 * @param {Record<string, unknown>} prevConfig
 * @param {Record<string, unknown>} nextConfig
 * @returns {{ added: string[], removed: string[], changed: Array<{ key: string, from: unknown, to: unknown }> }}
 */
export function diffConfigs(prevConfig, nextConfig) {
  const prev = isPlainObject(prevConfig) ? prevConfig : {};
  const next = isPlainObject(nextConfig) ? nextConfig : {};

  const prevKeys = new Set(Object.keys(prev));
  const nextKeys = new Set(Object.keys(next));

  const added = [];
  const removed = [];
  const changed = [];

  for (const key of [...nextKeys].sort()) {
    if (!prevKeys.has(key)) {
      added.push(key);
    } else if (!Object.is(prev[key], next[key])) {
      changed.push(key);
    }
  }

  for (const key of [...prevKeys].sort()) {
    if (!nextKeys.has(key)) {
      removed.push(key);
    }
  }

  return { added, removed, changed };
}
