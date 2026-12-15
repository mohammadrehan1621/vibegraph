const VALID_EFFECTS = new Set(['ALLOW', 'DENY']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Evaluate a list of policy rules against a context object.
 *
 * Semantics:
 * - When options.denyOverridesAllow === true, any matching DENY rule overrides all ALLOW rules and returns false.
 * - When options.denyOverridesAllow is omitted or false, any matching ALLOW rule returns true.
 * - Default decision when no ALLOW rule matches is false.
 *
 * @param {Array<{ id?: string, effect: 'ALLOW' | 'DENY', field: string, equals: unknown }>} rules
 * @param {Record<string, unknown>} context
 * @param {{ denyOverridesAllow?: boolean }} [options]
 * @returns {boolean}
 */
export function evaluatePolicy(rules, context, options = {}) {
  if (!Array.isArray(rules)) {
    throw new TypeError('Invalid rules: expected an array');
  }
  if (!isPlainObject(context)) {
    throw new TypeError('Invalid context: expected a non-null plain object');
  }

  const denyOverridesAllow = options?.denyOverridesAllow === true;
  let allowMatched = false;

  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i];
    if (!isPlainObject(rule)) {
      throw new TypeError(`Invalid rule at rules[${i}]: expected an object`);
    }
    if (!VALID_EFFECTS.has(rule.effect)) {
      throw new TypeError(`Invalid rule effect at rules[${i}]: expected 'ALLOW' or 'DENY'`);
    }
    if (typeof rule.field !== 'string' || rule.field.length === 0) {
      throw new TypeError(`Invalid rule field at rules[${i}]: expected a non-empty string`);
    }

    const matches = Object.hasOwn(context, rule.field) && context[rule.field] === rule.equals;
    if (!matches) {
      continue;
    }

    if (rule.effect === 'DENY') {
      if (denyOverridesAllow) {
        return false;
      }
      continue;
    }
    allowMatched = true;
  }

  return allowMatched;
}

/**
 * Summarize policy evaluation audit events.
 *
 * @param {Array<{ ruleId?: string, allowed: boolean }>} events
 * @returns {{ total: number, allowed: number, denied: number, ruleIds: string[] }}
 */
export function summarizeAudit(events) {
  if (!Array.isArray(events)) {
    throw new TypeError('Invalid events: expected an array');
  }

  let allowed = 0;
  let denied = 0;
  const ruleIdSet = new Set();

  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    if (!isPlainObject(event)) {
      throw new TypeError(`Invalid event at events[${i}]: expected an object`);
    }
    if (typeof event.allowed !== 'boolean') {
      throw new TypeError(`Invalid event.allowed at events[${i}]: expected a boolean`);
    }

    if (event.allowed) {
      allowed += 1;
    } else {
      denied += 1;
    }

    if (typeof event.ruleId === 'string' && event.ruleId.length > 0) {
      ruleIdSet.add(event.ruleId);
    }
  }

  const ruleIds = [...ruleIdSet].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  return {
    total: events.length,
    allowed,
    denied,
    ruleIds,
  };
}
