import { DiscoveryProvider, sha256Hex, validateProposedDelta } from '../intent-compiler-cycle02/cycle02-engine.mjs';

export class LocalHttpModelAdapter extends DiscoveryProvider {
  constructor({
    providerId = 'local-http-adapter-v1',
    methodologyId = 'local-model-proposal',
    endpoint = 'http://127.0.0.1:11434/api/generate',
    modelName = 'llama3.2',
    timeoutMs = 5000,
    maxResponseBytes = 65536,
  } = {}) {
    super(providerId, methodologyId);
    const u = new URL(endpoint);
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
      throw new Error(`External host rejected: ${u.hostname} (local loopback only)`);
    }
    this.endpoint = endpoint;
    this.modelName = modelName;
    this.timeoutMs = timeoutMs;
    this.maxResponseBytes = maxResponseBytes;
    this.accounting = { invocations: 0, failures: 0, totalBytes: 0, totalLatencyMs: 0 };
  }

  async proposeDecomposition({ rawIntent, signal = null } = {}) {
    if (typeof rawIntent !== 'string' || !rawIntent.trim()) {
      throw new Error('INVALID_INPUT: rawIntent must be a non-empty string');
    }
    this.accounting.invocations += 1;
    const start = Date.now();
    const requestBody = JSON.stringify({
      model: this.modelName,
      prompt: `Decompose this intent into JSON {"nodes":[{"nodeId":"req-objective","type":"OBJECTIVE","value":"...","status":"INFERRED","blocking":true,"dependsOn":[],"uncertainty":{"level":"LOW","reason":"..."}}]}. Intent: ${rawIntent}`,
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
