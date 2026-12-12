import assert from 'node:assert/strict';
import { sha256Hex } from './cycle02-engine.mjs';
import { classifyEvidenceTrust, createEvaluationHooks, createExperimentalRuntime } from './m3-experimental-runtime.mjs';

// 1. Normal isolated worker execution & manifest reproducibility
const rt1 = createExperimentalRuntime({
  experimentId: 'exp-001',
  sessionId: 'sess-001',
  methodologyId: 'm02-replay',
  executionMode: 'DETERMINISTIC_REPLAY',
  limits: { timeoutMs: 2000, maxInvocations: 5, maxCumulativeNodes: 10 },
});
const res1 = await rt1.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a portfolio website' } });
assert.equal(res1.nodes.length, 2);
const m1 = rt1.exportManifest();
assert.equal(m1.experimentId, 'exp-001');
assert.equal(m1.sessionId, 'sess-001');
assert.equal(m1.executionMode, 'DETERMINISTIC_REPLAY');
assert.equal(m1.manifestHash.length, 64);

// 2. Synchronous infinite-loop termination via child process SIGKILL
const loopRt = createExperimentalRuntime({
  experimentId: 'exp-loop',
  sessionId: 'sess-loop',
  methodologyId: 'm02-replay',
  limits: { timeoutMs: 150 },
});
await assert.rejects(
  () => loopRt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, behavior: 'infinite_loop' }),
  /Worker process terminated after 150ms timeout/
);
assert.equal(loopRt.getAccounting().terminatedProcesses, 1);

// 3. Cooperative cancellation via AbortSignal & cleanup after failure
const ac = new AbortController();
setTimeout(() => ac.abort(), 30);
await assert.rejects(
  () => loopRt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, behavior: 'delayed_response', delayMs: 500, signal: ac.signal }),
  /AbortSignal/
);

// 4. Concurrent invocation rejected
const concRt = createExperimentalRuntime({ experimentId: 'exp-conc', sessionId: 'sess-conc', methodologyId: 'm02-replay', limits: { timeoutMs: 1000 } });
const pSlow = concRt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, behavior: 'delayed_response', delayMs: 200 });
await assert.rejects(
  () => concRt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' } }),
  /Concurrent invocation rejected/
);
await pSlow;

// 5. Resource budget exhaustion (maxInvocations & maxCumulativeNodes)
const budgetRt = createExperimentalRuntime({ experimentId: 'exp-b', sessionId: 'sess-b', methodologyId: 'm02-replay', limits: { maxInvocations: 1, maxCumulativeNodes: 1 } });
await assert.rejects(() => budgetRt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' } }), /maxCumulativeNodes/);
await assert.rejects(() => budgetRt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' } }), /maxInvocations/);

// 6. Evidence trust boundary separation
const trust = classifyEvidenceTrust({ excerpt: 'WCAG 2.1 AA', excerptHash: sha256Hex('WCAG 2.1 AA') });
assert.equal(trust.excerptIntegrity, 'HASH_VERIFIED');
assert.equal(trust.sourceAuthentication, 'UNAUTHENTICATED_PROVIDER_CLAIM');
assert.equal(trust.evaluationStatus, 'UNVERIFIED');

// 7. Evaluation hooks
const hooks = createEvaluationHooks();
const metrics = hooks.computeMetrics({
  expectedIds: ['req-objective', 'q-site-type', 'q-auth-payments'],
  proposedIds: ['req-objective', 'q-site-type', 'q-extra'],
  criticalIds: ['q-auth-payments'],
  contradictionsDetected: 1,
  leakedSecrets: 0,
  stoppedReason: 'OPEN_BLOCKING_NODES',
  latencyMs: 12,
  resourceConsumption: { invocations: 1 },
});
assert.deepEqual(metrics.criticalOmissions, ['q-auth-payments']);
assert.deepEqual(metrics.unnecessaryQuestions, ['q-extra']);

console.log(JSON.stringify({ ok: true, m3RuntimeChecksPassed: 7, processIsolationVerified: true }));
