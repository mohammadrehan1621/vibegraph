import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NODE_STATUSES,
  UNCERTAINTY_LEVELS,
  assessReadiness,
  detectCycle,
  isUnsupportedDomain,
  sha256Hex,
  validateProvenance,
} from '../intent-compiler-cycle02/cycle02-engine.mjs';

const SAFE_TASK_ID = /^[A-Za-z0-9._-]+$/;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INV_PATH = path.resolve(__dirname, '../../mcp-server/tool-inventory.json');
let CANONICAL_TOOLS_LOADED_FROM_INVENTORY = false;
const CANONICAL_TOOLS = (() => {
  try {
    const inv = JSON.parse(fs.readFileSync(INV_PATH, 'utf8'));
    const list = inv.tools || inv;
    const set = new Set(list.map((t) => t.name || t));
    set.add('run_command');
    CANONICAL_TOOLS_LOADED_FROM_INVENTORY = true;
    return set;
  } catch {
    return new Set(['run_command', 'run_gate_check', 'verify_checkpoint', 'audit_security_project', 'audit_accessibility']);
  }
})();
export { CANONICAL_TOOLS_LOADED_FROM_INVENTORY };

export function compileIntentGraphToContract({ taskId, projectDir, scope, graph, gateBindings }) {
  if (typeof taskId !== 'string' || !SAFE_TASK_ID.test(taskId) || taskId === '.' || taskId === '..') {
    throw new Error(`Invalid or unsafe taskId: ${taskId}`);
  }
  if (typeof projectDir !== 'string' || !projectDir.trim()) throw new Error('projectDir must be a non-empty string');
  if (typeof scope !== 'string' || !scope.trim()) throw new Error('scope must be a non-empty string');

  if (!graph || typeof graph !== 'object' || !Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    throw new Error('Fail-closed compilation rejected: empty or malformed graph');
  }
  if (graph.domain !== 'WEBSITE_ENGINEERING' && graph.domain !== 'UNSUPPORTED_NON_WEBSITE') {
    throw new Error(`Unknown or unsupported domain classification: ${graph.domain}`);
  }

  for (const n of graph.nodes) {
    if (!NODE_STATUSES.includes(n.status)) throw new Error(`Invalid requirement status '${n.status}' on '${n.nodeId}'`);
    if (typeof n.blocking !== 'boolean') throw new Error(`Missing or invalid blocking metadata on '${n.nodeId}'`);
    if (n.dependsOn !== undefined && (!Array.isArray(n.dependsOn) || n.dependsOn.some((d) => typeof d !== 'string' || !d.trim()))) {
      throw new Error(`Invalid dependsOn entry on '${n.nodeId}': must be non-empty strings`);
    }
    if (!n.uncertainty || !UNCERTAINTY_LEVELS.includes(n.uncertainty.level)) {
      throw new Error(`Missing or invalid uncertainty metadata on '${n.nodeId}'`);
    }
    if (n.status === 'CONFIRMED' && (typeof n.value !== 'string' || !n.value.trim())) {
      throw new Error(`Confirmed requirement '${n.nodeId}' must have a non-empty string value`);
    }
    if (Array.isArray(n.provenance)) {
      for (const p of n.provenance) validateProvenance(p);
    }
  }

  const readiness = assessReadiness(graph);
  if (!readiness.engineeringReady) {
    throw new Error(`Fail-closed compilation rejected: ${readiness.classification} (${readiness.stoppingReason})`);
  }
  for (const n of graph.nodes) {
    if (n.uncertainty.level === 'HIGH') throw new Error(`Requirement '${n.nodeId}' has HIGH uncertainty and cannot be compiled`);
  }
  if (isUnsupportedDomain(graph.rawIntent)) {
    throw new Error('Fail-closed compilation rejected: unsupported rawIntent domain');
  }

  const objNode = graph.nodes.find((n) => n.nodeId === 'req-objective');
  if (!objNode) throw new Error('Missing primary objective node: req-objective');
  if (!objNode.blocking || objNode.status !== 'CONFIRMED') {
    throw new Error('Primary objective req-objective must be blocking and CONFIRMED');
  }
  if (typeof objNode.value !== 'string' || objNode.value.trim() !== String(graph.rawIntent || '').trim()) {
    throw new Error('Inconsistent primary objective and rawIntent');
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
    if (typeof g.tool !== 'string' || !CANONICAL_TOOLS.has(g.tool)) throw new Error(`Gate '${g.gateId}' has unknown tool: ${g.tool}`);
    if (g.command !== undefined && typeof g.command !== 'string') throw new Error(`Gate '${g.gateId}' command must be a string`);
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
  if (!normalizedGates.some((g) => g.mandatory)) throw new Error('Contract must include at least one mandatory verification gate');
  normalizedGates.sort((a, b) => a.gateId.localeCompare(b.gateId));

  const sortedNodes = [...graph.nodes].sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  const traceability = sortedNodes.map((n) => ({
    nodeId: n.nodeId,
    status: n.status,
    blocking: n.blocking,
    uncertainty: n.uncertainty,
    value: n.value ?? null,
    dependsOn: [...(n.dependsOn || [])].sort(),
    provenance: (n.provenance || [])
      .map((p) => ({ sourceId: p.sourceId, sourceType: p.sourceType, uri: p.uri, excerptHash: p.excerptHash }))
      .sort((a, b) => `${a.sourceId}|${a.uri}|${a.excerptHash}`.localeCompare(`${b.sourceId}|${b.uri}|${b.excerptHash}`)),
    representedInContract: Boolean(n.blocking || n.status === 'CONFIRMED'),
  }));
  const traceabilityDigest = sha256Hex(JSON.stringify({ rawIntent: graph.rawIntent, domain: graph.domain, nodes: traceability }));

  const mandatoryRequirements = sortedNodes
    .filter((n) => n.blocking || n.status === 'CONFIRMED')
    .map((n) => `${n.nodeId}: ${n.value}`);
  mandatoryRequirements.push(`traceability-digest: ${traceabilityDigest}`);

  if (mandatoryRequirements.length <= 1) throw new Error('No mandatory requirements present in graph');

  const contractPayload = {
    taskId,
    projectDir: projectDir.trim(),
    scope: scope.trim(),
    mandatoryRequirements,
    gates: normalizedGates,
  };

  return {
    contractPayload,
    traceability,
    traceabilityDigest,
    contractHash: sha256Hex(JSON.stringify(contractPayload)),
    integrityNote: 'contractHash provides deterministic checksum integrity, not authenticated origin.',
  };
}
