/**
 * Validates a configuration object against a schema with `required` fields and `types`.
 * @param {Record<string, unknown>} config
 * @param {{ required?: string[], types?: Record<string, string> }} schema
 * @param {{ strictKeys?: boolean }} options
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateConfig(config, schema = {}, options = {}) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return { valid: false, errors: ['Config must be a non-null plain object'] };
  }

  const required = Array.isArray(schema.required) ? schema.required : [];
  for (const key of required) {
    if (!(key in config) || config[key] === undefined || config[key] === null) {
      errors.push(`Missing required field: ${key}`);
    }
  }

  const types = schema.types && typeof schema.types === 'object' ? schema.types : {};
  for (const [key, expectedType] of Object.entries(types)) {
    if (!(key in config) || config[key] === undefined) continue;
    const val = config[key];
    const actualType = Array.isArray(val) ? 'array' : val === null ? 'null' : typeof val;
    if (actualType !== expectedType) {
      errors.push(`Field "${key}" expected type "${expectedType}" but got "${actualType}"`);
    }
  }

  if (options?.strictKeys === true) {
    const allowedKeys = new Set(Object.keys(types));
    for (const key of Object.keys(config)) {
      if (!allowedKeys.has(key)) {
        errors.push(`Unknown key not declared in schema.types: ${key}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Computes a shallow diff between two configuration objects.
 * @param {Record<string, unknown>} prevConfig
 * @param {Record<string, unknown>} nextConfig
 * @returns {{ added: Record<string, unknown>, removed: Record<string, unknown>, changed: Record<string, { from: unknown, to: unknown }> }}
 */
export function diffConfigs(prevConfig = {}, nextConfig = {}) {
  const added = {};
  const removed = {};
  const changed = {};

  const prevKeys = new Set(Object.keys(prevConfig));
  const nextKeys = new Set(Object.keys(nextConfig));

  for (const key of nextKeys) {
    if (!prevKeys.has(key)) {
      added[key] = nextConfig[key];
    } else if (!Object.is(prevConfig[key], nextConfig[key])) {
      changed[key] = { from: prevConfig[key], to: nextConfig[key] };
    }
  }

  for (const key of prevKeys) {
    if (!nextKeys.has(key)) {
      removed[key] = prevConfig[key];
    }
  }

  return { added, removed, changed };
}
