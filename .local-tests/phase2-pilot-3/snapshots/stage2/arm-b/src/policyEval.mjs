/**
 * Evaluates a list of policy rules against a context object.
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
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    throw new TypeError('Invalid context: expected a non-null plain object');
  }

  const denyOverridesAllow = options?.denyOverridesAllow === true;
  let hasMatchingAllow = false;

  for (const rule of rules) {
    if (!rule || typeof rule !== 'object') continue;
    if (context[rule.field] !== rule.equals) continue;

    if (denyOverridesAllow && rule.effect === 'DENY') {
      return false;
    }
    if (rule.effect === 'ALLOW') {
      hasMatchingAllow = true;
    }
  }

  return hasMatchingAllow;
}

/**
 * Summarizes audit events into counts and deterministically sorted unique rule IDs.
 *
 * @param {Array<{ ruleId?: string, allowed?: boolean }>} events
 * @returns {{ total: number, allowed: number, denied: number, ruleIds: string[] }}
 */
export function summarizeAudit(events) {
  if (!Array.isArray(events)) {
    throw new TypeError('Invalid events: expected an array');
  }

  let allowed = 0;
  let denied = 0;
  const ruleIdSet = new Set();

  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    if (event.allowed === true) {
      allowed += 1;
    } else if (event.allowed === false) {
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
