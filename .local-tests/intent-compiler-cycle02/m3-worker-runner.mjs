import { MockDiscoveryProvider } from './cycle02-engine.mjs';

process.on('message', async (msg) => {
  try {
    if (msg.behavior === 'infinite_loop') {
      // eslint-disable-next-line no-constant-condition
      while (true) {}
    }
    if (msg.behavior === 'delayed_response') {
      await new Promise((r) => setTimeout(r, msg.delayMs || 500));
    }
    if (msg.behavior === 'throw_error') {
      throw new Error(msg.errorMessage || 'Worker provider error');
    }
    const provider = new MockDiscoveryProvider(msg.providerId || 'mock-worker', msg.methodologyId || 'mock-replay');
    const result = await provider[msg.method](msg.input);
    process.send({ ok: true, result });
  } catch (err) {
    process.send({ ok: false, error: err.message });
  }
});
