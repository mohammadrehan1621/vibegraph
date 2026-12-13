import assert from 'node:assert/strict';
import { importColabInferenceExport } from './p2_3-colab-importer.mjs';

// 1. Invalid export schemaVersion rejected
assert.throws(() => importColabInferenceExport({ schemaVersion: '9.9.9', results: [] }), /Unsupported Colab export schemaVersion/);

// 2. Missing modelId & negative token counts rejected into rejected[]
const res = importColabInferenceExport({
  schemaVersion: '1.0.0',
  results: [
    { caseIndex: 1, rawIntent: 'Build a site', modelId: '', rawResponse: '{"nodes":[]}' },
    { caseIndex: 2, rawIntent: 'Build a site', modelId: 'qwen', promptTokens: -5, rawResponse: '{"nodes":[]}' },
  ],
});
assert.equal(res.accepted.length, 0);
assert.equal(res.rejected.length, 2);

console.log(JSON.stringify({ ok: true, evidenceFixChecksPassed: 2 }));
