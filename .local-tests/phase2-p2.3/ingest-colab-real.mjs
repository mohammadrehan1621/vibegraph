import assert from 'node:assert/strict';
import fs from 'node:fs';
import { confirmNode, createGraph } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from '../phase2-p2.1/p2_1-contract-bridge.mjs';
import { createOfflinePipelineDryRun } from '../phase2-p2.2/p2_2-offline-pipeline.mjs';
import { importColabInferenceExport } from './p2_3-colab-importer.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('./vibegraph_colab_p23_export.json', import.meta.url), 'utf8'));
const imported = importColabInferenceExport(raw);
assert.equal(imported.accepted.length, 1);
assert.equal(imported.rejected.length, 0);

const item = imported.accepted[0];
const graph = createGraph(item.rawIntent, item.delta);
confirmNode(graph, 'req-objective', item.rawIntent);

const compiled = compileIntentGraphToContract({
  taskId: 'colab-real-qwen-01',
  projectDir: '.',
  scope: 'colab-real-inference-smoke-test',
  graph,
  gateBindings: [{ gateId: 'g1-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' }],
});

const sim = createOfflinePipelineDryRun(compiled);
sim.recordSyntheticReceipt({
  simulationId: sim.simulationId,
  contractHash: compiled.contractHash,
  gateId: 'g1-build',
  receiptId: 'r-colab-1',
  status: 'PASS',
  tool: 'run_command',
  command: 'npm run build',
});
const completion = sim.assessDryRunCompletion();
assert.equal(completion.classification, 'DRY_RUN_COMPLETE_SIMULATED');
assert.equal(completion.actualVerifiedComplete, false);

console.log(JSON.stringify({
  ok: true,
  modelId: item.modelId,
  modelRevision: raw.results[0].modelRevision,
  gpu: raw.gpu,
  promptTokens: raw.results[0].promptTokens,
  completionTokens: raw.results[0].completionTokens,
  latencyMs: raw.results[0].latencyMs,
  peakVRAM_GiB: raw.results[0].peakVRAM_GiB,
  contractHash: compiled.contractHash,
  dryRunClassification: completion.classification,
  actualVerifiedComplete: completion.actualVerifiedComplete,
}));
