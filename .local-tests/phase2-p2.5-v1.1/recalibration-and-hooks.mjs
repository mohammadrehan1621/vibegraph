import { authorizeAction, isPathInsideRoot } from './managed-session.mjs';

const ALLOWED_EXECUTABLES = new Set(['node', 'npm']);
const SHELL_META_RE = /[;&|`$<>]/;

export function authorizeStructuredCommand(binding, cmdSpec, stateSecret) {
  const base = authorizeAction(binding, {
    actionType: 'COMMAND_EXECUTION',
    conversationId: cmdSpec?.conversationId,
    sessionId: cmdSpec?.sessionId,
    workspaceRoot: cmdSpec?.workspaceRoot,
    revision: cmdSpec?.revision,
    contractId: cmdSpec?.contractId,
    nowMs: cmdSpec?.nowMs
  }, stateSecret);
  if (!base.allowed) return base;

  if (!cmdSpec || typeof cmdSpec.executable !== 'string' || !ALLOWED_EXECUTABLES.has(cmdSpec.executable)) {
    return { allowed: false, reason: 'UNAPPROVED_EXECUTABLE' };
  }
  if (!Array.isArray(cmdSpec.args)) {
    return { allowed: false, reason: 'INVALID_COMMAND_ARGS' };
  }
  if (cmdSpec.cwd && !isPathInsideRoot(cmdSpec.cwd, binding.workspaceRoot) && cmdSpec.cwd !== binding.workspaceRoot) {
    return { allowed: false, reason: 'COMMAND_CWD_OUTSIDE_WORKSPACE' };
  }
  for (const arg of cmdSpec.args) {
    if (typeof arg !== 'string' || SHELL_META_RE.test(arg)) {
      return { allowed: false, reason: 'SHELL_METACHARACTER_REJECTED' };
    }
    if ((arg.includes('/') || arg.includes('\\') || arg.startsWith('..')) && !isPathInsideRoot(arg, binding.workspaceRoot)) {
      return { allowed: false, reason: 'COMMAND_ARG_OUTSIDE_WORKSPACE' };
    }
  }
  return { allowed: true, reason: 'AUTHORIZED_STRUCTURED_COMMAND' };
}

export function recalibrateDependencies(nodes, revisedId) {
  if (!Array.isArray(nodes)) throw new Error('MALFORMED_DEPENDENCY_GRAPH');
  const map = new Map(nodes.map((n) => [n.id, { ...n }]));
  if (!map.has(revisedId)) throw new Error(`UNKNOWN_REQUIREMENT:${revisedId}`);

  // Cycle detection
  const visiting = new Set();
  const visited = new Set();
  const visit = (id) => {
    if (visiting.has(id)) throw new Error(`CYCLE_DETECTED:${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    const node = map.get(id);
    for (const dep of node?.dependsOn || []) {
      if (!map.has(dep)) throw new Error(`UNKNOWN_DEPENDENCY:${dep}`);
      visit(dep);
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of map.keys()) visit(id);

  // Invalidate revised requirement itself
  const revNode = map.get(revisedId);
  revNode.status = 'REVISED_NEEDS_REAUTH';
  revNode.authorizationValid = false;
  revNode.contractValid = false;
  revNode.revision = (revNode.revision || 1) + 1;

  const queue = [revisedId];
  const invalidated = new Set([revisedId]);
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

export function evaluateRuntimeHook(hookEvent, binding, stateSecret) {
  if (!hookEvent || typeof hookEvent !== 'object') {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MALFORMED_HOOK_EVENT' };
  }
  if (hookEvent.managed === false) {
    return { decision: 'allow', mode: 'OBSERVATION', reason: 'unmanaged_conversation' };
  }
  if (!binding) {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'FAIL_CLOSED_MISSING_BINDING' };
  }
  if (!hookEvent.actionType) {
    return { decision: 'deny', mode: 'ENFORCEMENT', reason: 'MISSING_HOOK_ACTION_TYPE' };
  }
  if (hookEvent.actionType === 'COMMAND_EXECUTION') {
    const res = authorizeStructuredCommand(binding, hookEvent, stateSecret);
    return { decision: res.allowed ? 'allow' : 'deny', mode: 'ENFORCEMENT', reason: res.reason };
  }
  const res = authorizeAction(binding, hookEvent, stateSecret);
  return { decision: res.allowed ? 'allow' : 'deny', mode: 'ENFORCEMENT', reason: res.reason };
}
