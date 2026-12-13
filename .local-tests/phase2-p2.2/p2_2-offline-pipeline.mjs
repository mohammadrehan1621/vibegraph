import crypto from 'node:crypto';
import { detectCycle, sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';

export const GATE_AUTHORIZED_TOOLS = new Set([
  'run_command',
  'run_gate_check',
  'audit_security_project',
  'audit_accessibility',
]);

export function ingestCompiledContract(compiled) {
  if (!compiled || typeof compiled !== 'object' || !compiled.contractPayload) {
    throw new Error('Malformed compiled contract bundle');
  }
  const actualHash = sha256Hex(JSON.stringify(compiled.contractPayload));
  if (compiled.contractHash !== actualHash) {
    throw new Error('Contract integrity check failed: contractHash mismatch');
  }
  const { gates } = compiled.contractPayload;
  if (!Array.isArray(gates) || gates.length === 0) {
    throw new Error('Contract must contain at least one gate');
  }
  const seen = new Set();
  for (const g of gates) {
    if (!g || typeof g.gateId !== 'string' || !g.gateId.trim()) throw new Error('Gate missing gateId');
    if (seen.has(g.gateId)) throw new Error(`Duplicate gateId: ${g.gateId}`);
    seen.add(g.gateId);
    if (typeof g.mandatory !== 'boolean') throw new Error(`Gate '${g.gateId}' missing boolean mandatory`);
    if (!Array.isArray(g.dependsOn)) throw new Error(`Gate '${g.gateId}' missing dependsOn array`);
    if (!GATE_AUTHORIZED_TOOLS.has(g.tool)) {
      throw new Error(`Tool '${g.tool}' on gate '${g.gateId}' is not authorized for verification gates`);
    }
    if ((g.tool === 'run_command' || g.tool === 'run_gate_check') && (typeof g.command !== 'string' || !g.command.trim())) {
      throw new Error(`Gate '${g.gateId}' with tool '${g.tool}' requires non-empty command`);
    }
  }
  if (!gates.some((g) => g.mandatory)) {
    throw new Error('Contract must include at least one mandatory verification gate');
  }
  for (const g of gates) {
    for (const d of g.dependsOn) {
      if (d === g.gateId) throw new Error(`Gate '${g.gateId}' cannot depend on itself`);
      if (!seen.has(d)) throw new Error(`Gate '${g.gateId}' depends on nonexistent gate '${d}'`);
    }
  }
  if (detectCycle(gates.map((g) => ({ nodeId: g.gateId, dependsOn: g.dependsOn })))) {
    throw new Error('Gate dependency cycle detected');
  }
  if (!Array.isArray(compiled.traceability) || compiled.traceability.length === 0 || typeof compiled.traceabilityDigest !== 'string') {
    throw new Error('Missing required traceability or traceabilityDigest');
  }
  for (const t of compiled.traceability) {
    if (t.provenance !== undefined && !Array.isArray(t.provenance)) {
      throw new Error(`Invalid or empty provenance metadata on node '${t.nodeId}'`);
    }
    for (const p of t.provenance || []) {
      if (!p || typeof p !== 'object' || !p.sourceId?.trim() || !p.uri?.trim() || !p.excerptHash?.trim()) {
        throw new Error(`Invalid or empty provenance metadata on node '${t.nodeId}'`);
      }
    }
  }
  const objReq = compiled.contractPayload.mandatoryRequirements.find((r) => r.startsWith('req-objective: '));
  const rawIntent = objReq ? objReq.slice('req-objective: '.length) : '';
  const actualTraceDigest = sha256Hex(JSON.stringify({ rawIntent, domain: 'WEBSITE_ENGINEERING', nodes: compiled.traceability }));
  if (actualTraceDigest !== compiled.traceabilityDigest || !compiled.contractPayload.mandatoryRequirements.includes(`traceability-digest: ${compiled.traceabilityDigest}`)) {
    throw new Error('Traceability digest verification failed');
  }
  return { contractHash: actualHash, contractPayload: structuredClone(compiled.contractPayload) };
}

export function createOfflinePipelineDryRun(compiled) {
  const { contractHash, contractPayload } = ingestCompiledContract(compiled);
  const simulationId = `sim-${crypto.randomUUID()}`;
  const gateStates = new Map(contractPayload.gates.map((g) => [g.gateId, { ...g, status: 'OPEN', generation: 0 }]));
  const seenReceipts = new Set();
  const history = [{ event: 'SIMULATED_REGISTRATION', simulationId, contractHash, taskId: contractPayload.taskId }];

  function invalidateDependents(rootGateId) {
    const queue = [rootGateId];
    const visited = new Set([rootGateId]);
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const g of gateStates.values()) {
        if ((g.dependsOn || []).includes(cur) && !visited.has(g.gateId)) {
          visited.add(g.gateId);
          if (g.status === 'PASS') g.status = 'STALE';
          queue.push(g.gateId);
        }
      }
    }
  }

  function getNextAuthorizedAction() {
    for (const g of contractPayload.gates) {
      const st = gateStates.get(g.gateId);
      if (st.status === 'PASS') continue;
      const depsMet = (g.dependsOn || []).every((d) => gateStates.get(d)?.status === 'PASS');
      if (depsMet) return { simulationId, gateId: g.gateId, tool: g.tool, command: g.command ?? null, syntheticOnly: true };
    }
    return null;
  }

  function recordSyntheticReceipt({ gateId, receiptId, status, simulationId: recSimId, contractHash: recHash, tool, command, requiredArtifacts, dependencyGenerations }) {
    if (!gateStates.has(gateId)) throw new Error(`Unknown gateId: ${gateId}`);
    if (typeof receiptId !== 'string' || !receiptId.trim()) throw new Error('receiptId is required');
    if (seenReceipts.has(receiptId)) throw new Error(`Duplicate or replayed synthetic receipt: ${receiptId}`);
    if (!['PASS', 'FAIL', 'STALE'].includes(status)) throw new Error(`Invalid receipt status: ${status}`);
    if (recSimId !== simulationId) throw new Error('Receipt simulationId mismatch or missing');
    if (recHash !== contractHash) throw new Error('Receipt contractHash mismatch or missing');

    const gate = gateStates.get(gateId);
    if (tool !== gate.tool) throw new Error(`Receipt tool mismatch or missing: expected ${gate.tool}, got ${tool}`);
    if (gate.command !== undefined && command !== gate.command) throw new Error('Receipt command binding mismatch or missing');
    if (Array.isArray(gate.requiredArtifacts) && gate.requiredArtifacts.length > 0) {
      const exp = [...gate.requiredArtifacts].sort();
      const got = Array.isArray(requiredArtifacts) ? [...requiredArtifacts].sort() : null;
      if (!got || JSON.stringify(exp) !== JSON.stringify(got)) {
        throw new Error('Receipt requiredArtifacts binding mismatch or missing');
      }
    }
    if (gate.dependsOn && gate.dependsOn.length > 0) {
      if (!dependencyGenerations || typeof dependencyGenerations !== 'object') {
        throw new Error('Receipt dependencyGenerations binding required');
      }
      for (const d of gate.dependsOn) {
        if (dependencyGenerations[d] !== gateStates.get(d)?.generation) {
          throw new Error(`Obsolete or mismatched upstream generation for dependency '${d}'`);
        }
      }
    }

    const depsMet = (gate.dependsOn || []).every((d) => gateStates.get(d)?.status === 'PASS');
    if (!depsMet) throw new Error(`Dependency bypass blocked for gate '${gateId}'`);

    seenReceipts.add(receiptId);
    gate.status = status;
    gate.generation += 1;
    invalidateDependents(gateId);
    history.push({ event: 'SYNTHETIC_RECEIPT', simulationId, gateId, receiptId, status, generation: gate.generation, synthetic: true });
    return { simulationId, gateId, status, generation: gate.generation, synthetic: true };
  }

  function assessDryRunCompletion() {
    const required = new Set();
    const queue = [...gateStates.values()].filter((g) => g.mandatory).map((g) => g.gateId);
    while (queue.length > 0) {
      const id = queue.shift();
      if (required.has(id)) continue;
      required.add(id);
      for (const d of gateStates.get(id)?.dependsOn || []) queue.push(d);
    }
    const allRequiredPass = [...required].every((id) => gateStates.get(id)?.status === 'PASS');
    return {
      simulationId,
      simulatedReady: allRequiredPass,
      classification: allRequiredPass ? 'DRY_RUN_COMPLETE_SIMULATED' : 'DRY_RUN_INCOMPLETE_OR_FAILED',
      actualVerifiedComplete: false,
      contractHash,
      history: structuredClone(history),
    };
  }

  return { simulationId, getNextAuthorizedAction, recordSyntheticReceipt, assessDryRunCompletion };
}
