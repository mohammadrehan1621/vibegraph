import { sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';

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
  for (const g of gates) {
    if (!GATE_AUTHORIZED_TOOLS.has(g.tool)) {
      throw new Error(`Tool '${g.tool}' on gate '${g.gateId}' is not authorized for verification gates`);
    }
    if ((g.tool === 'run_command' || g.tool === 'run_gate_check') && (typeof g.command !== 'string' || !g.command.trim())) {
      throw new Error(`Gate '${g.gateId}' with tool '${g.tool}' requires non-empty command`);
    }
  }
  if (Array.isArray(compiled.traceability)) {
    for (const t of compiled.traceability) {
      for (const p of t.provenance || []) {
        if (!p.sourceId?.trim() || !p.uri?.trim() || !p.excerptHash?.trim()) {
          throw new Error(`Empty-string provenance metadata on node '${t.nodeId}'`);
        }
      }
    }
  }
  return { contractHash: actualHash, contractPayload: structuredClone(compiled.contractPayload) };
}

export function createOfflinePipelineDryRun(compiled) {
  const { contractHash, contractPayload } = ingestCompiledContract(compiled);
  const gateStates = new Map(contractPayload.gates.map((g) => [g.gateId, { ...g, status: 'OPEN' }]));
  const seenReceipts = new Set();
  const history = [{ event: 'SIMULATED_REGISTRATION', contractHash, taskId: contractPayload.taskId }];

  function getNextAuthorizedAction() {
    for (const g of contractPayload.gates) {
      const st = gateStates.get(g.gateId);
      if (st.status === 'PASS') continue;
      const depsMet = (g.dependsOn || []).every((d) => gateStates.get(d)?.status === 'PASS');
      if (depsMet) return { gateId: g.gateId, tool: g.tool, command: g.command ?? null, syntheticOnly: true };
    }
    return null;
  }

  function recordSyntheticReceipt({ gateId, receiptId, status }) {
    if (!gateStates.has(gateId)) throw new Error(`Unknown gateId: ${gateId}`);
    if (typeof receiptId !== 'string' || !receiptId.trim()) throw new Error('receiptId is required');
    if (seenReceipts.has(receiptId)) throw new Error(`Duplicate or replayed synthetic receipt: ${receiptId}`);
    if (!['PASS', 'FAIL', 'STALE'].includes(status)) throw new Error(`Invalid receipt status: ${status}`);
    const gate = gateStates.get(gateId);
    const depsMet = (gate.dependsOn || []).every((d) => gateStates.get(d)?.status === 'PASS');
    if (!depsMet) throw new Error(`Dependency bypass blocked for gate '${gateId}'`);
    seenReceipts.add(receiptId);
    gate.status = status;
    history.push({ event: 'SYNTHETIC_RECEIPT', gateId, receiptId, status, synthetic: true });
    return { gateId, status, synthetic: true };
  }

  function assessDryRunCompletion() {
    const mandatoryGates = [...gateStates.values()].filter((g) => g.mandatory);
    const allMandatoryPass = mandatoryGates.every((g) => g.status === 'PASS');
    return {
      simulatedReady: allMandatoryPass,
      classification: allMandatoryPass ? 'DRY_RUN_COMPLETE_SIMULATED' : 'DRY_RUN_INCOMPLETE_OR_FAILED',
      actualVerifiedComplete: false,
      contractHash,
      history: structuredClone(history),
    };
  }

  return { getNextAuthorizedAction, recordSyntheticReceipt, assessDryRunCompletion };
}
