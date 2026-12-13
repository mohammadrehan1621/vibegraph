import { validateProposedDelta } from '../intent-compiler-cycle02/cycle02-engine.mjs';

export function importColabInferenceExport(exportData) {
  if (!exportData || typeof exportData !== 'object' || !Array.isArray(exportData.results)) {
    throw new Error('Malformed Colab export: results array required');
  }
  if (exportData.schemaVersion !== '1.0.0') {
    throw new Error(`Unsupported Colab export schemaVersion: ${exportData.schemaVersion}`);
  }
  const accepted = [];
  const rejected = [];
  for (const r of exportData.results) {
    try {
      if (!r || typeof r.modelId !== 'string' || !r.modelId.trim()) {
        throw new Error('Missing modelId in Colab result');
      }
      if (typeof r.rawIntent !== 'string' || !r.rawIntent.trim()) {
        throw new Error('Missing rawIntent in Colab result');
      }
      if (r.promptTokens !== undefined && (typeof r.promptTokens !== 'number' || !Number.isFinite(r.promptTokens) || r.promptTokens < 0)) {
        throw new Error('Invalid negative or non-finite promptTokens');
      }
      if (r.completionTokens !== undefined && (typeof r.completionTokens !== 'number' || !Number.isFinite(r.completionTokens) || r.completionTokens < 0)) {
        throw new Error('Invalid negative or non-finite completionTokens');
      }
      const parsed = typeof r.rawResponse === 'string' ? JSON.parse(r.rawResponse) : r.normalizedProposal;
      const validated = validateProposedDelta(parsed);
      accepted.push({ caseIndex: r.caseIndex, rawIntent: r.rawIntent, modelId: r.modelId, delta: validated, importedOffline: true });
    } catch (err) {
      rejected.push({ caseIndex: r?.caseIndex ?? null, rawIntent: r?.rawIntent ?? null, error: err.message });
    }
  }
  return { accepted, rejected, importedOffline: true };
}
