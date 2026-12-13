import { validateProposedDelta } from '../intent-compiler-cycle02/cycle02-engine.mjs';

export function importColabInferenceExport(exportData) {
  if (!exportData || typeof exportData !== 'object' || !Array.isArray(exportData.results)) {
    throw new Error('Malformed Colab export: results array required');
  }
  const accepted = [];
  const rejected = [];
  for (const r of exportData.results) {
    try {
      const parsed = typeof r.rawResponse === 'string' ? JSON.parse(r.rawResponse) : r.normalizedProposal;
      const validated = validateProposedDelta(parsed);
      accepted.push({ caseIndex: r.caseIndex, rawIntent: r.rawIntent, modelId: r.modelId, delta: validated, importedOffline: true });
    } catch (err) {
      rejected.push({ caseIndex: r.caseIndex, rawIntent: r.rawIntent, error: err.message });
    }
  }
  return { accepted, rejected, importedOffline: true };
}
