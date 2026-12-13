import assert from 'node:assert/strict';
import { confirmNode, createGraph } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from '../phase2-p2.1/p2_1-contract-bridge.mjs';
import { createOfflinePipelineDryRun } from '../phase2-p2.2/p2_2-offline-pipeline.mjs';
import { importColabInferenceExport } from './p2_3-colab-importer.mjs';

const sampleExport = {
  schemaVersion: '1.0.0',
  device: 'cuda',
  gpu: 'Tesla T4',
  results: [
    {
      caseIndex: 1,
      rawIntent: 'Build a portfolio website',
      modelId: 'Qwen/Qwen2.5-1.5B-Instruct',
      rawResponse: JSON.stringify({
        nodes: [
          { nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build a portfolio website', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW', reason: 'colab' } },
        ],
      }),
    },
    {
      caseIndex: 2,
      rawIntent: 'Bad case',
      modelId: 'Qwen/Qwen2.5-1.5B-Instruct',
      rawResponse: '{invalid-json',
    },
  ],
};

const imported = importColabInferenceExport(sampleExport);
assert.equal(imported.accepted.length, 1);
assert.equal(imported.rejected.length, 1);
assert.equal(imported.importedOffline, true);

const g = createGraph(imported.accepted[0].rawIntent, imported.accepted[0].delta);
confirmNode(g, 'req-objective', 'Build a portfolio website');
const c = compileIntentGraphToContract({
  taskId: 'colab-e2e',
  projectDir: '.',
  scope: 's',
  graph: g,
  gateBindings: [{ gateId: 'g1', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' }],
});
const sim = createOfflinePipelineDryRun(c);
sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: c.contractHash, gateId: 'g1', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'npm run build' });
assert.equal(sim.assessDryRunCompletion().actualVerifiedComplete, false);

console.log(JSON.stringify({ ok: true, colabImporterChecksPassed: 3, actualColabInferenceExecuted: false }));
