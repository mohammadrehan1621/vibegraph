import { DiscoveryProvider, sha256Hex, validateProposedDelta } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { LocalHttpModelAdapter } from '../phase2-p2.3/p2_3-local-model-adapter.mjs';

export class DeterministicFollowUpProvider extends DiscoveryProvider {
  constructor(providerId = 'deterministic-followup-v1', methodologyId = 'bounded-deterministic-p24', fixtures = {}) {
    super(providerId, methodologyId);
    this.fixtures = fixtures;
  }

  async proposeDecomposition({ rawIntent }) {
    if (this.fixtures.onDecompose) return this.fixtures.onDecompose(rawIntent);
    const lower = String(rawIntent || '').toLowerCase();
    const isEcom = /e-?commerce|shop|store|checkout|cart/.test(lower);
    const nodes = [
      {
        nodeId: 'req-objective',
        type: 'OBJECTIVE',
        label: 'Primary Objective',
        value: rawIntent,
        status: 'INFERRED',
        blocking: true,
        dependsOn: [],
        uncertainty: { level: 'LOW', reason: 'Direct user intent' },
        proposedBy: 'AI',
      },
      {
        nodeId: 'q-site-type',
        type: 'QUESTION',
        label: 'Site Category',
        value: isEcom ? 'e-commerce' : null,
        status: isEcom ? 'INFERRED' : 'OPEN',
        blocking: true,
        dependsOn: ['req-objective'],
        uncertainty: { level: 'MEDIUM', reason: 'Requires operator confirmation' },
        proposedBy: 'AI',
      },
    ];
    if (isEcom) {
      nodes.push({
        nodeId: 'q-auth-payments',
        type: 'QUESTION',
        label: 'Checkout & Payments',
        value: null,
        status: 'OPEN',
        blocking: true,
        dependsOn: ['q-site-type'],
        uncertainty: { level: 'HIGH', reason: 'Payment gateway not specified' },
        proposedBy: 'AI',
      });
    }
    return {
      providerId: this.providerId,
      methodologyId: this.methodologyId,
      rankingBasis: 'DETERMINISTIC_TOPO_ORDER_NOT_M02_OPTIMAL',
      nodes,
    };
  }

  async proposeFollowUp({ graph, targetNodeId = null, contradictionReport = null, turnIndex = 1 } = {}) {
    if (this.fixtures.onFollowUp) {
      return this.fixtures.onFollowUp({ graph, targetNodeId, contradictionReport, turnIndex });
    }
    const existingIds = new Set((graph?.nodes || []).map((n) => n.nodeId));
    const proposed = [];

    if (contradictionReport?.blockingContradictions?.length > 0) {
      const first = contradictionReport.blockingContradictions[0];
      const clarificationId = `q-clarify-${first.category.toLowerCase()}-t${turnIndex}`;
      if (!existingIds.has(clarificationId)) {
        proposed.push({
          nodeId: clarificationId,
          type: 'QUESTION',
          label: `Clarify ${first.category}`,
          value: null,
          status: 'OPEN',
          blocking: true,
          dependsOn: first.nodeIds.filter((id) => existingIds.has(id)),
          uncertainty: { level: 'MEDIUM', reason: `Contradiction clarification: ${first.evidence}` },
          proposedBy: 'AI',
        });
      }
    } else {
      const siteType = (graph?.nodes || []).find((n) => n.nodeId === 'q-site-type');
      if (siteType && !existingIds.has('q-hosting-mode')) {
        proposed.push({
          nodeId: 'q-hosting-mode',
          type: 'QUESTION',
          label: 'Target Hosting Mode',
          value: 'edge-workers',
          status: 'RECOMMENDED',
          blocking: true,
          dependsOn: ['q-site-type'],
          uncertainty: { level: 'LOW', reason: 'Deterministic follow-up rule for hosting target' },
          proposedBy: 'AI',
        });
      } else if (targetNodeId && existingIds.has(targetNodeId) && !existingIds.has(`q-followup-${targetNodeId}`)) {
        proposed.push({
          nodeId: `q-followup-${targetNodeId}`,
          type: 'QUESTION',
          label: `Follow-up for ${targetNodeId}`,
          value: null,
          status: 'OPEN',
          blocking: false,
          dependsOn: [targetNodeId],
          uncertainty: { level: 'MEDIUM', reason: 'Deterministic follow-up clarification' },
          proposedBy: 'AI',
        });
      }
    }

    return {
      providerId: this.providerId,
      methodologyId: this.methodologyId,
      rankingBasis: 'DETERMINISTIC_TOPO_ORDER_NOT_M02_OPTIMAL',
      nodes: proposed,
    };
  }
}

export class LocalHttpFollowUpAdapter extends LocalHttpModelAdapter {
  constructor(opts = {}) {
    super({
      providerId: opts.providerId || 'local-http-followup-v1',
      methodologyId: opts.methodologyId || 'local-model-multiturn',
      ...opts,
    });
  }

  async proposeFollowUp({ graph, targetNodeId = null, contradictionReport = null, turnIndex = 1, signal = null } = {}) {
    if (!graph || !Array.isArray(graph.nodes) || graph.nodes.length === 0) {
      throw new Error('INVALID_INPUT: graph with non-empty nodes is required for proposeFollowUp');
    }
    this.accounting.invocations += 1;
    const start = Date.now();
    const requestBody = JSON.stringify({
      model: this.modelName,
      prompt: JSON.stringify({
        task: 'PROPOSE_FOLLOWUP_NODES',
        turnIndex,
        targetNodeId,
        rawIntent: graph.rawIntent,
        nodes: graph.nodes.map((n) => ({ nodeId: n.nodeId, status: n.status, value: n.value, dependsOn: n.dependsOn })),
        blockingContradictions: (contradictionReport?.blockingContradictions || []).map((c) => ({ ruleId: c.ruleId, nodeIds: c.nodeIds, evidence: c.evidence })),
      }),
      format: 'json',
      stream: false,
    });
    const requestHash = sha256Hex(requestBody);

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error('TIMEOUT')), this.timeoutMs);
    const onExternalAbort = () => ac.abort(new Error('CANCELLED'));
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        this.accounting.failures += 1;
        throw new Error('CANCELLED');
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      let res;
      try {
        res = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: requestBody,
          redirect: 'error',
          signal: ac.signal,
        });
      } catch (err) {
        if (ac.signal.aborted) throw ac.signal.reason || err;
        throw new Error(`CONNECTION_ERROR: ${err.message}`);
      }
      if (!res.ok) throw new Error(`HTTP_ERROR: ${res.status}`);

      const reader = res.body?.getReader();
      const chunks = [];
      let totalBytes = 0;
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > this.maxResponseBytes) {
            await reader.cancel();
            throw new Error(`RESPONSE_TOO_LARGE: exceeded ${this.maxResponseBytes} bytes`);
          }
          chunks.push(value);
        }
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('MALFORMED_JSON: invalid JSON from local model');
      }

      let delta = parsed.delta || parsed;
      let usage = { promptTokens: 0, completionTokens: 0, accountingSource: 'UNAVAILABLE' };
      if (typeof parsed.response === 'string') {
        if (parsed.done !== true) throw new Error('INCOMPLETE_OLLAMA_RESPONSE: done must be true');
        if (typeof parsed.model !== 'string' || !parsed.model.trim()) throw new Error('MISSING_OLLAMA_MODEL: model identity required');
        try {
          delta = JSON.parse(parsed.response);
        } catch {
          throw new Error('MALFORMED_OLLAMA_RESPONSE_JSON: invalid JSON inside response field');
        }
        usage = {
          promptTokens: typeof parsed.prompt_eval_count === 'number' ? parsed.prompt_eval_count : 0,
          completionTokens: typeof parsed.eval_count === 'number' ? parsed.eval_count : 0,
          accountingSource: (parsed.prompt_eval_count !== undefined || parsed.eval_count !== undefined) ? 'PROVIDER_REPORTED' : 'UNAVAILABLE',
        };
      }

      const validated = validateProposedDelta(delta);
      const responseHash = sha256Hex(rawText);
      const latencyMs = Date.now() - start;
      this.accounting.totalBytes += totalBytes;
      this.accounting.totalLatencyMs += latencyMs;

      return {
        ...validated,
        providerId: this.providerId,
        methodologyId: this.methodologyId,
        modelName: parsed.model || this.modelName,
        usage,
        provenance: { requestHash, responseHash, latencyMs, bytesReceived: totalBytes },
      };
    } catch (err) {
      this.accounting.failures += 1;
      throw err;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function importColabMultiTurnExport(exportData) {
  if (!exportData || typeof exportData !== 'object' || exportData.schemaVersion !== '1.0.0') {
    throw new Error(`Unsupported or malformed Colab multi-turn export schemaVersion: ${exportData?.schemaVersion}`);
  }
  if (!Array.isArray(exportData.turns) || exportData.turns.length === 0) {
    throw new Error('Malformed Colab multi-turn export: non-empty turns array required');
  }

  const accepted = [];
  const rejected = [];
  let expectedTurnIndex = 1;
  const seenTurnIndices = new Set();

  for (const t of exportData.turns) {
    try {
      if (!t || typeof t !== 'object') throw new Error('Malformed turn entry: object required');
      if (!Number.isInteger(t.turnIndex) || t.turnIndex < 1) {
        throw new Error(`Invalid turnIndex '${t.turnIndex}': positive integer required`);
      }
      if (seenTurnIndices.has(t.turnIndex)) {
        throw new Error(`Duplicate turnIndex: ${t.turnIndex}`);
      }
      if (t.turnIndex !== expectedTurnIndex) {
        throw new Error(`Out-of-order or gapped turnIndex: expected ${expectedTurnIndex}, got ${t.turnIndex}`);
      }
      if (typeof t.modelId !== 'string' || !t.modelId.trim()) {
        throw new Error(`Missing modelId on turn ${t.turnIndex}`);
      }
      if (t.turnType !== 'DECOMPOSITION' && t.turnType !== 'FOLLOW_UP') {
        throw new Error(`Invalid turnType '${t.turnType}' on turn ${t.turnIndex}`);
      }
      if (t.promptTokens !== undefined && (typeof t.promptTokens !== 'number' || !Number.isFinite(t.promptTokens) || t.promptTokens < 0)) {
        throw new Error(`Invalid promptTokens on turn ${t.turnIndex}`);
      }
      if (t.completionTokens !== undefined && (typeof t.completionTokens !== 'number' || !Number.isFinite(t.completionTokens) || t.completionTokens < 0)) {
        throw new Error(`Invalid completionTokens on turn ${t.turnIndex}`);
      }

      const rawObj = typeof t.rawResponse === 'string' ? JSON.parse(t.rawResponse) : t.normalizedProposal;
      const validated = validateProposedDelta(rawObj);
      seenTurnIndices.add(t.turnIndex);
      expectedTurnIndex += 1;

      accepted.push({
        turnIndex: t.turnIndex,
        turnType: t.turnType,
        modelId: t.modelId,
        targetNodeId: t.targetNodeId ?? null,
        rawIntent: t.rawIntent ?? null,
        delta: validated,
        promptTokens: t.promptTokens ?? 0,
        completionTokens: t.completionTokens ?? 0,
        responseSHA256: t.responseSHA256 ?? sha256Hex(typeof t.rawResponse === 'string' ? t.rawResponse : JSON.stringify(validated)),
        importedOffline: true,
        untrustedProposal: true,
      });
    } catch (err) {
      rejected.push({
        turnIndex: t?.turnIndex ?? null,
        error: err.message,
      });
      if (Number.isInteger(t?.turnIndex) && t.turnIndex === expectedTurnIndex) {
        seenTurnIndices.add(t.turnIndex);
        expectedTurnIndex += 1;
      }
    }
  }

  return {
    schemaVersion: exportData.schemaVersion,
    importedOffline: true,
    untrustedProposal: true,
    accepted,
    rejected,
    strictlyOrdered: rejected.length === 0,
  };
}
