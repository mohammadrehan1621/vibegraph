import assert from 'node:assert/strict';
import http from 'node:http';
import { confirmNode, createGraph } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from '../phase2-p2.1/p2_1-contract-bridge.mjs';
import { createOfflinePipelineDryRun } from '../phase2-p2.2/p2_2-offline-pipeline.mjs';
import { LocalHttpModelAdapter } from './p2_3-local-model-adapter.mjs';

let mode = 'ok';
const server = http.createServer(async (req, res) => {
  if (mode === 'drop') { req.socket.destroy(); return; }
  if (mode === 'delay') { await new Promise((r) => setTimeout(r, 250)); }
  if (mode === 'bad_json') { res.end('{bad'); return; }
  if (mode === 'oversized') { res.end('x'.repeat(2048)); return; }
  if (mode === 'bad_schema') { res.end(JSON.stringify({ nodes: [{ nodeId: 'a', status: 'CONFIRMED' }] })); return; }
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({
    nodes: [
      { nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build a portfolio website', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW', reason: 'local-model' } },
      { nodeId: 'q-site-type', type: 'QUESTION', value: null, status: 'OPEN', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'MEDIUM', reason: 'needs-confirm' } },
    ],
  }));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const endpoint = `http://127.0.0.1:${port}/api/generate`;

try {
  // 1. External host rejected
  assert.throws(() => new LocalHttpModelAdapter({ endpoint: 'https://api.openai.com/v1' }), /External host rejected/);

  // 2. Successful HTTP request + End-to-End (Adapter -> Graph -> P2.1 Contract -> P2.2 Dry-Run)
  const adapter = new LocalHttpModelAdapter({ endpoint, timeoutMs: 150, maxResponseBytes: 1024 });
  mode = 'ok';
  const delta = await adapter.proposeDecomposition({ rawIntent: 'Build a portfolio website' });
  assert.equal(delta.nodes.length, 2);
  assert.equal(delta.provenance.requestHash.length, 64);

  const graph = createGraph('Build a portfolio website', delta);
  confirmNode(graph, 'req-objective', 'Build a portfolio website');
  confirmNode(graph, 'q-site-type', 'portfolio');
  const compiled = compileIntentGraphToContract({
    taskId: 'p23-e2e',
    projectDir: '.',
    scope: 's',
    graph,
    gateBindings: [{ gateId: 'g1', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' }],
  });
  const sim = createOfflinePipelineDryRun(compiled);
  sim.recordSyntheticReceipt({ simulationId: sim.simulationId, contractHash: compiled.contractHash, gateId: 'g1', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'npm run build' });
  assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_COMPLETE_SIMULATED');
  assert.equal(sim.assessDryRunCompletion().actualVerifiedComplete, false);

  // 3. Delayed response timeout
  mode = 'delay';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /TIMEOUT/);

  // 4. Cancellation
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 20);
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website', signal: ac.signal }), /CANCELLED/);

  // 5. Malformed JSON, oversized, bad schema, connection drop
  mode = 'bad_json';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /MALFORMED_JSON/);
  mode = 'oversized';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /RESPONSE_TOO_LARGE/);
  mode = 'bad_schema';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /Unauthorized state transition/);
  mode = 'drop';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /CONNECTION_ERROR/);

  console.log(JSON.stringify({ ok: true, p23ChecksPassed: 8, ollamaLocalInference: 'OLLAMA_UNAVAILABLE' }));
} finally {
  server.close();
}
