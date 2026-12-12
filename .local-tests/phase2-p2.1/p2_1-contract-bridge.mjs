import { assessReadiness, sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';

const SAFE_TASK_ID = /^[A-Za-z0-9._-]+$/;

export function compileIntentGraphToContract({ taskId, projectDir, scope, graph, gateBindings }) {
  if (typeof taskId !== 'string' || !SAFE_TASK_ID.test(taskId)) {
    throw new Error(`Invalid or unsafe taskId: ${taskId}`);
  }
  if (typeof projectDir !== 'string' || !projectDir.trim()) {
    throw new Error('projectDir must be a non-empty string');
  }
  if (typeof scope !== 'string' || !scope.trim()) {
    throw new Error('scope must be a non-empty string');
  }

  // Independently re-evaluate readiness; never trust caller-supplied labels
  const readiness = assessReadiness(graph);
  if (!readiness.engineeringReady) {
    throw new Error(`Fail-closed compilation rejected: ${readiness.classification} (${readiness.stoppingReason})`);
  }

  if (!Array.isArray(gateBindings) || gateBindings.length === 0) {
    throw new Error('Missing mandatory verification gates: gateBindings must be non-empty');
  }

  const seenGates = new Set();
  const normalizedGates = [];
  for (const g of gateBindings) {
    if (!g || typeof g.gateId !== 'string' || !g.gateId.trim()) throw new Error('Gate missing gateId');
    if (seenGates.has(g.gateId)) throw new Error(`Duplicate gateId: ${g.gateId}`);
    seenGates.add(g.gateId);
    if (typeof g.title !== 'string' || !g.title.trim()) throw new Error(`Gate '${g.gateId}' missing title`);
    if (typeof g.mandatory !== 'boolean') throw new Error(`Gate '${g.gateId}' missing boolean mandatory`);
    if (!Array.isArray(g.dependsOn)) throw new Error(`Gate '${g.gateId}' missing dependsOn array`);
    if (typeof g.tool !== 'string' || !g.tool.trim()) throw new Error(`Gate '${g.gateId}' missing tool`);
    if (g.tool === 'run_command' && (typeof g.command !== 'string' || !g.command.trim())) {
      throw new Error(`Gate '${g.gateId}' with tool 'run_command' requires non-empty command`);
    }
    normalizedGates.push({
      gateId: g.gateId,
      title: g.title,
      mandatory: g.mandatory,
      dependsOn: [...g.dependsOn].sort(),
      tool: g.tool,
      ...(g.command ? { command: g.command } : {}),
      ...(Array.isArray(g.requiredArtifacts) ? { requiredArtifacts: [...g.requiredArtifacts].sort() } : {}),
    });
  }

  if (!normalizedGates.some((g) => g.mandatory)) {
    throw new Error('Contract must include at least one mandatory verification gate');
  }
  normalizedGates.sort((a, b) => a.gateId.localeCompare(b.gateId));

  const sortedNodes = [...graph.nodes].sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  const mandatoryRequirements = sortedNodes
    .filter((n) => n.blocking || n.status === 'CONFIRMED')
    .map((n) => `${n.nodeId}: ${n.value}`);

  if (mandatoryRequirements.length === 0) {
    throw new Error('No mandatory requirements present in graph');
  }

  const contractPayload = {
    taskId,
    projectDir: projectDir.trim(),
    scope: scope.trim(),
    mandatoryRequirements,
    gates: normalizedGates,
  };

  const traceability = sortedNodes.map((n) => ({
    nodeId: n.nodeId,
    status: n.status,
    dependsOn: [...(n.dependsOn || [])].sort(),
    representedInContract: mandatoryRequirements.some((r) => r.startsWith(`${n.nodeId}: `)),
  }));

  const contractHash = sha256Hex(JSON.stringify(contractPayload));
  return {
    contractPayload,
    traceability,
    contractHash,
    integrityNote: 'contractHash provides deterministic checksum integrity, not authenticated origin.',
  };
}
