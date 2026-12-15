import { authorizeAction } from './managed-session-v1.1.mjs';

const SUPPORTED_HOOK_EVENTS = new Set(['PreToolUse', 'PreInvocation']);

export function recalibrateDependencies(nodes, revisedId) {
  if (!Array.isArray(nodes)) throw new Error('MALFORMED_GRAPH');
  const map = new Map(nodes.map((n) => [n.id, { ...n }]));
  if (!map.has(revisedId)) throw new Error(`UNKNOWN_REQUIREMENT:${revisedId}`);

  // Invalidate the revised requirement itself
  const rootNode = map.get(revisedId);
  rootNode.status = 'REVISED';
  rootNode.revision = (rootNode.revision || 1) + 1;
  rootNode.authorizationValid = false;
  rootNode.contractValid = false;

  const queue = [revisedId];
  const invalidated = new Set([revisedId]);

  while (queue.length > 0) {
    const curr = queue.shift();
    for (const node of map.values()) {
      if (Array.isArray(node.dependsOn) && node.dependsOn.includes(curr)) {
        if (node.id === revisedId) throw new Error('DEPENDENCY_CYCLE_DETECTED');
        if (!invalidated.has(node.id)) {
          node.status = 'STALE';
          node.authorizationValid = false;
          node.contractValid = false;
          invalidated.add(node.id);
          queue.push(node.id);
        }
      }
    }
  }
  return { nodes: Array.from(map.values()), invalidatedIds: Array.from(invalidated) };
}

export function evaluateRuntimeHook(hookEvent, binding) {
  if (!hookEvent || typeof hookEvent !== 'object') {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'FAIL_CLOSED_MISSING_HOOK_EVENT' };
  }
  if (hookEvent.managed === false) {
    return { decision: 'allow', mode: 'OBSERVATION', reason: 'unmanaged_conversation' };
  }
  if (!SUPPORTED_HOOK_EVENTS.has(hookEvent.eventType)) {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'UNSUPPORTED_HOOK_EVENT_TYPE' };
  }
  if (!hookEvent.actionType) {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MISSING_ACTION_TYPE_IN_MANAGED_HOOK' };
  }
  if (!binding) {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'FAIL_CLOSED_MISSING_BINDING' };
  }
  const res = authorizeAction(binding, hookEvent);
  return {
    decision: res.allowed ? 'allow' : 'deny',
    mode: 'ENFORCEMENT',
    reason: res.reason
  };
}
