import { authorizeAction } from './managed-session.mjs';

export function recalibrateDependencies(nodes, revisedId) {
  const map = new Map(nodes.map((n) => [n.id, { ...n }]));
  if (!map.has(revisedId)) throw new Error(`UNKNOWN_REQUIREMENT:${revisedId}`);
  const queue = [revisedId];
  const invalidated = new Set();

  while (queue.length > 0) {
    const curr = queue.shift();
    for (const node of map.values()) {
      if (Array.isArray(node.dependsOn) && node.dependsOn.includes(curr) && !invalidated.has(node.id)) {
        node.status = 'STALE';
        node.authorizationValid = false;
        node.contractValid = false;
        invalidated.add(node.id);
        queue.push(node.id);
      }
    }
  }
  return { nodes: Array.from(map.values()), invalidatedIds: Array.from(invalidated) };
}

export function evaluateRuntimeHook(hookEvent, binding) {
  if (!hookEvent || !binding) {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'FAIL_CLOSED_MISSING_STATE' };
  }
  const res = authorizeAction(binding, {
    actionType: hookEvent.actionType || 'IMPLEMENTATION_WRITE',
    targetPath: hookEvent.targetPath,
    command: hookEvent.command,
    conversationId: hookEvent.conversationId,
    workspaceRoot: hookEvent.workspaceRoot,
    revision: hookEvent.revision,
    contractId: hookEvent.contractId
  });
  return {
    decision: res.allowed ? 'allow' : 'deny',
    mode: 'ENFORCEMENT',
    reason: res.reason
  };
}
