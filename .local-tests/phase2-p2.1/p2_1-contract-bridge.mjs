import { assessReadiness, detectCycle, isUnsupportedDomain, sha256Hex, validateProvenance } from '../intent-compiler-cycle02/cycle02-engine.mjs';

const SAFE_TASK_ID = /^[A-Za-z0-9._-]+$/;
const ALLOWED_TOOLS = new Set(['run_command', 'run_gate_check', 'verify_checkpoint', 'audit_security_project', 'audit_accessibility']);

export function compileIntentGraphToContract({ taskId, projectDir, scope, graph, gateBindings }) {
  if (typeof taskId !== 'string' || !SAFE_TASK_ID.test(taskId) || taskId === '.' || taskId === '..') {
    throw new Error(`Invalid or unsafe taskId: ${taskId}`);
  }
  if (typeof projectDir !== 'string' || !projectDir.trim()) {
    throw new Error('projectDir must be a non-empty string');
  }
  if (typeof scope !== 'string' || !scope.trim()) {
    throw new Error('scope must be a non-empty string');
  }

  // Independently re-evaluate readiness & domain/uncertainty/provenance; never trust caller-supplied labels
  const readiness = assessReadiness(graph);
  if (!readiness.engineeringReady) {
    throw new Error(`Fail-closed compilation rejected: ${readiness.classification} (${readiness.stoppingReason})`);
  }
  if (isUnsupportedDomain(graph.rawIntent)) {
    throw new Error('Fail-closed compilation rejected: unsupported rawIntent domain');
  }
  for (const n of graph.nodes) {
    if (n.status === 'CONFIRMED' && (typeof n.value !== 'string' || !n.value.trim())) {
      throw new Error(`Confirmed requirement '${n.nodeId}' must have a non-empty string value`);
    }
    if (n.uncertainty?.level === 'HIGH') {
      throw new Error(`Requirement '${n.nodeId}' has HIGH uncertainty and cannot be compiled`);
    }
    if (Array.isArray(n.provenance)) {
      for (const p of n.provenance) validateProvenance(p);
    }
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
    if (typeof g.tool !== 'string' || !ALLOWED_TOOLS.has(g.tool)) throw new Error(`Gate '${g.gateId}' has unknown tool: ${g.tool}`);
    if (g.tool === 'run_command' && (typeof g.command !== 'string' || !g.command.trim())) {
      throw new Error(`Gate '${g.gateId}' with tool 'run_command' requires non-empty command`);
    }
    if (g.requiredArtifacts !== undefined) {
      if (!Array.isArray(g.requiredArtifacts) || g.requiredArtifacts.some((a) => typeof a !== 'string' || !a.trim())) {
        throw new Error(`Gate '${g.gateId}' requiredArtifacts must be an array of non-empty strings`);
      }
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

  for (const g of normalizedGates) {
    for (const d of g.dependsOn) {
      if (d === g.gateId) throw new Error(`Gate '${g.gateId}' cannot depend on itself`);
      if (!seenGates.has(d)) throw new Error(`Gate '${g.gateId}' depends on nonexistent gate '${d}'`);
    }
  }
  if (detectCycle(normalizedGates.map((g) => ({ nodeId: g.gateId, dependsOn: g.dependsOn })))) {
    throw new Error('Gate dependency cycle detected');
  }
  if (!normalizedGates.some((g) => g.mandatory)) {
    throw new Error('Contract must include at least one mandatory verification gate');
  }
  normalizedGates.sort((a, b) => a.gateId.localeCompare(b.gateId));

  const sortedNodes = [...graph.nodes].sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  const traceability = sortedNodes.map((n) => ({
    nodeId: n.nodeId,
    status: n.status,
    dependsOn: [...(n.dependsOn || [])].sort(),
    provenanceHashes: (n.provenance || []).map((p) => p.excerptHash).sort(),
    representedInContract: Boolean(n.blocking || n.status === 'CONFIRMED'),
  }));
  const traceabilityDigest = sha256Hex(JSON.stringify(traceability));

  const mandatoryRequirements = sortedNodes
    .filter((n) => n.blocking || n.status === 'CONFIRMED')
    .map((n) => `${n.nodeId}: ${n.value}`);
  mandatoryRequirements.push(`traceability-digest: ${traceabilityDigest}`);

  if (mandatoryRequirements.length <= 1) {
    throw new Error('No mandatory requirements present in graph');
  }

  const contractPayload = {
    taskId,
    projectDir: projectDir.trim(),
    scope: scope.trim(),
    mandatoryRequirements,
    gates: normalizedGates,
  };

  const contractHash = sha256Hex(JSON.stringify(contractPayload));
  return {
    contractPayload,
    traceability,
    traceabilityDigest,
    contractHash,
    integrityNote: 'contractHash provides deterministic checksum integrity, not authenticated origin.',
  };
}
