import { runProviderWithLimits, sha256Hex } from './cycle02-engine.mjs';

export function createM3ExperimentSession({ methodologyId, modelIdentity = { name: 'mock', version: '0.0.0' }, limits = {} } = {}) {
  if (!methodologyId) throw new Error('methodologyId is required');
  const transcript = [];
  const accounting = { invocations: 0, totalNodesProposed: 0, totalLatencyMs: 0, failures: 0 };

  return {
    methodologyId,
    modelIdentity,
    async invoke(provider, method, input) {
      const start = Date.now();
      accounting.invocations += 1;
      try {
        const delta = await runProviderWithLimits(provider, method, input, limits);
        const latencyMs = Date.now() - start;
        accounting.totalLatencyMs += latencyMs;
        accounting.totalNodesProposed += delta.nodes.length;
        transcript.push({ step: transcript.length + 1, method, inputHash: sha256Hex(JSON.stringify(input)), proposedCount: delta.nodes.length, latencyMs, ok: true });
        return delta;
      } catch (err) {
        accounting.failures += 1;
        transcript.push({ step: transcript.length + 1, method, inputHash: sha256Hex(JSON.stringify(input)), error: err.message, ok: false });
        throw err;
      }
    },
    exportEvidence() {
      const payload = { methodologyId, modelIdentity, accounting: { ...accounting }, transcript: [...transcript] };
      return { ...payload, evidenceHash: sha256Hex(JSON.stringify(payload)) };
    },
  };
}
