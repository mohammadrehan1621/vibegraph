import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { importColabInferenceExport } from '../phase2-p2.3/p2_3-colab-importer.mjs';
import {
  DeterministicFollowUpProvider,
  LocalHttpFollowUpAdapter,
  importColabMultiTurnExport,
} from './p2_4-multiturn-providers.mjs';
import {
  compileSessionContract,
  confirmRequirement,
  createMultiTurnSession,
  ingestImportedColabTurns,
  ingestModelTurn,
} from './p2_4-multiturn-engine.mjs';

// 1. DeterministicFollowUpProvider.proposeFollowUp works without M-02 optimality claim
const det = new DeterministicFollowUpProvider();
const sDet = createMultiTurnSession({ rawIntent: 'Build a portfolio website' });
const dec = await det.proposeDecomposition({ rawIntent: 'Build a portfolio website' });
assert.equal(dec.rankingBasis, 'DETERMINISTIC_TOPO_ORDER_NOT_M02_OPTIMAL');
await ingestModelTurn(sDet, { provider: det, method: 'proposeDecomposition' });
const fuTurn = await ingestModelTurn(sDet, { provider: det, method: 'proposeFollowUp', input: { targetNodeId: 'q-site-type' } });
assert.ok(fuTurn.turnRecord.targetNodeIds.includes('q-hosting-mode'));

// 2. LocalHttpFollowUpAdapter.proposeFollowUp (loopback mock: ok, Ollama-native, malicious CONFIRMED, timeout, abort, redirect)
let mode = 'ok';
const server = http.createServer(async (req, res) => {
  if (mode === 'redirect') { res.writeHead(302, { Location: 'https://example.com/' }); res.end(); return; }
  if (mode === 'delay') { await new Promise((r) => setTimeout(r, 200)); }
  if (mode === 'oversized') { res.end('z'.repeat(2048)); return; }
  res.setHeader('content-type', 'application/json');
  if (mode === 'malicious_confirm') {
    res.end(JSON.stringify({ nodes: [{ nodeId: 'q-extra', type: 'QUESTION', value: 'hacked', status: 'CONFIRMED', blocking: true }] }));
    return;
  }
  if (mode === 'ollama_followup') {
    res.end(JSON.stringify({
      model: 'qwen2.5:1.5b',
      done: true,
      prompt_eval_count: 55,
      eval_count: 33,
      response: JSON.stringify({
        nodes: [{ nodeId: 'q-cdn-cache', type: 'QUESTION', value: 'cloudflare-cdn', status: 'RECOMMENDED', blocking: false, dependsOn: ['q-hosting-mode'], uncertainty: { level: 'LOW', reason: 'ollama-followup' } }],
      }),
    }));
    return;
  }
  res.end(JSON.stringify({
    nodes: [{ nodeId: 'q-theme', type: 'QUESTION', value: 'minimal-dark', status: 'INFERRED', blocking: false, dependsOn: ['q-site-type'], uncertainty: { level: 'LOW', reason: 'http-followup' } }],
  }));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const endpoint = `http://127.0.0.1:${server.address().port}/api/generate`;

try {
  assert.throws(() => new LocalHttpFollowUpAdapter({ endpoint: 'https://api.anthropic.com/v1' }), /External host rejected/);

  const adapter = new LocalHttpFollowUpAdapter({ endpoint, modelName: 'qwen2.5:1.5b', timeoutMs: 120, maxResponseBytes: 1024 });

  mode = 'ok';
  const rOk = await adapter.proposeFollowUp({ graph: sDet.graph, targetNodeId: 'q-site-type', turnIndex: 3 });
  assert.equal(rOk.nodes[0].nodeId, 'q-theme');

  mode = 'ollama_followup';
  const rOllama = await adapter.proposeFollowUp({ graph: sDet.graph, targetNodeId: 'q-hosting-mode', turnIndex: 4 });
  assert.equal(rOllama.nodes[0].nodeId, 'q-cdn-cache');
  assert.equal(rOllama.usage.promptTokens, 55);
  assert.equal(rOllama.usage.accountingSource, 'PROVIDER_REPORTED');

  mode = 'malicious_confirm';
  await assert.rejects(() => adapter.proposeFollowUp({ graph: sDet.graph, turnIndex: 5 }), /Unauthorized state transition/);

  mode = 'delay';
  await assert.rejects(() => adapter.proposeFollowUp({ graph: sDet.graph, turnIndex: 6 }), /TIMEOUT/);

  mode = 'oversized';
  await assert.rejects(() => adapter.proposeFollowUp({ graph: sDet.graph, turnIndex: 7 }), /RESPONSE_TOO_LARGE/);

  mode = 'redirect';
  await assert.rejects(() => adapter.proposeFollowUp({ graph: sDet.graph, turnIndex: 8 }), /CONNECTION_ERROR|redirect/);

  const ac = new AbortController();
  setTimeout(() => ac.abort(), 15);
  mode = 'delay';
  await assert.rejects(() => adapter.proposeFollowUp({ graph: sDet.graph, turnIndex: 9, signal: ac.signal }), /CANCELLED/);
} finally {
  server.close();
}

// 3. Imported Colab multi-turn fixture -> session -> P2.1 compilation
const goodColab = JSON.parse(fs.readFileSync(new URL('./fixtures/colab-multiturn-fixture.json', import.meta.url), 'utf8'));
const impGood = importColabMultiTurnExport(goodColab);
assert.equal(impGood.accepted.length, 2);
assert.equal(impGood.rejected.length, 0);
assert.equal(impGood.strictlyOrdered, true);

const sColab = createMultiTurnSession({ rawIntent: goodColab.turns[0].rawIntent });
ingestImportedColabTurns(sColab, impGood);
confirmRequirement(sColab, { nodeId: 'req-objective', confirmationMode: 'SCRIPTED_DEMO' });
confirmRequirement(sColab, { nodeId: 'q-site-type', confirmationMode: 'SCRIPTED_DEMO' });
confirmRequirement(sColab, { nodeId: 'q-auth-payments', value: 'stripe-checkout', confirmationMode: 'SCRIPTED_DEMO' });
confirmRequirement(sColab, { nodeId: 'q-hosting-mode', confirmationMode: 'SCRIPTED_DEMO' });
const compiledColab = compileSessionContract(sColab, {
  taskId: 'p24-colab-multiturn',
  projectDir: '.',
  scope: 'colab-multiturn-e2e',
  gateBindings: [{ gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' }],
});
assert.equal(compiledColab.actualVerifiedComplete, false);
assert.equal(compiledColab.confirmationAudit.scriptedDemoCount, 4);

// 4. Genuine P2.3 real Qwen Colab export replay as Turn 1 + deterministic follow-up turn
const realP23 = JSON.parse(fs.readFileSync(new URL('../phase2-p2.3/vibegraph_colab_p23_export.json', import.meta.url), 'utf8'));
const impP23 = importColabInferenceExport(realP23);
assert.equal(impP23.accepted.length, 1);
const sReal = createMultiTurnSession({ rawIntent: impP23.accepted[0].rawIntent });
const wrapP23 = importColabMultiTurnExport({
  schemaVersion: '1.0.0',
  turns: [{
    turnIndex: 1,
    turnType: 'DECOMPOSITION',
    modelId: impP23.accepted[0].modelId,
    rawIntent: impP23.accepted[0].rawIntent,
    normalizedProposal: impP23.accepted[0].delta,
    promptTokens: realP23.results[0].promptTokens,
    completionTokens: realP23.results[0].completionTokens,
  }],
});
ingestImportedColabTurns(sReal, wrapP23);
await ingestModelTurn(sReal, { provider: det, method: 'proposeFollowUp', input: { targetNodeId: 'req-objective' } });
assert.equal(sReal.turns.length, 3);

// 5. Scenario H: Incomplete, malformed, out-of-order, duplicate, negative-token, and unauthorized-CONFIRMED Colab turns rejected
const badColab = JSON.parse(fs.readFileSync(new URL('./fixtures/colab-multiturn-bad-fixture.json', import.meta.url), 'utf8'));
const impBad = importColabMultiTurnExport(badColab);
assert.equal(impBad.accepted.length, 1);
assert.equal(impBad.rejected.length, 5);
assert.equal(impBad.strictlyOrdered, false);
assert.throws(() => importColabMultiTurnExport({ schemaVersion: '9.9.9', turns: [] }), /Unsupported/);

console.log(JSON.stringify({ ok: true, p24ProvidersAndColabChecksPassed: 12, actualVerifiedComplete: false }));
