import assert from 'node:assert/strict';
import http from 'node:http';
import { LocalHttpModelAdapter } from './p2_3-local-model-adapter.mjs';

let mode = 'ollama_ok';
const server = http.createServer((req, res) => {
  if (mode === 'redirect') {
    res.writeHead(302, { Location: 'https://example.com/' });
    res.end();
    return;
  }
  res.setHeader('content-type', 'application/json');
  if (mode === 'incomplete') {
    res.end(JSON.stringify({ model: 'qwen2.5:0.5b', done: false, response: '{"nodes":[]}' }));
    return;
  }
  if (mode === 'bad_inner_json') {
    res.end(JSON.stringify({ model: 'qwen2.5:0.5b', done: true, response: '{bad' }));
    return;
  }
  res.end(JSON.stringify({
    model: 'qwen2.5:0.5b',
    done: true,
    prompt_eval_count: 25,
    eval_count: 42,
    response: JSON.stringify({
      nodes: [
        { nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build a portfolio website', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW', reason: 'ollama' } },
      ],
    }),
  }));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const endpoint = `http://127.0.0.1:${server.address().port}/api/generate`;

try {
  const adapter = new LocalHttpModelAdapter({ endpoint, modelName: 'qwen2.5:0.5b', timeoutMs: 500 });

  // 1. Ollama-native response normalization + usage extraction
  mode = 'ollama_ok';
  const res = await adapter.proposeDecomposition({ rawIntent: 'Build a portfolio website' });
  assert.equal(res.modelName, 'qwen2.5:0.5b');
  assert.equal(res.nodes[0].status, 'INFERRED');
  assert.equal(res.usage.promptTokens, 25);
  assert.equal(res.usage.completionTokens, 42);
  assert.equal(res.usage.accountingSource, 'PROVIDER_REPORTED');

  // 2. Incomplete response (done: false) rejected
  mode = 'incomplete';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /INCOMPLETE_OLLAMA_RESPONSE/);

  // 3. Malformed inner JSON rejected
  mode = 'bad_inner_json';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /MALFORMED_OLLAMA_RESPONSE_JSON/);

  // 4. Redirect to external host blocked
  mode = 'redirect';
  await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website' }), /CONNECTION_ERROR|redirect/);

  console.log(JSON.stringify({ ok: true, ollamaNativeChecksPassed: 4 }));
} finally {
  server.close();
}
