import assert from 'node:assert/strict';
import { createExperimentalRuntime, normalizeUsageAccounting } from './m3-experimental-runtime.mjs';

// 1. Missing usage -> UNAVAILABLE
const u0 = normalizeUsageAccounting(null);
assert.equal(u0.accountingSource, 'UNAVAILABLE');
assert.equal(u0.accountingVerificationStatus, 'UNAVAILABLE');
assert.equal(u0.totalTokens, 0);

// 2. Reasoning tokens not double-counted when included in completionTokens
const u1 = normalizeUsageAccounting({ promptTokens: 100, completionTokens: 50, reasoningTokens: 20, reportedCost: 0.002 });
assert.equal(u1.totalTokens, 150);
assert.equal(u1.accountingSource, 'PROVIDER_REPORTED');
assert.equal(u1.accountingVerificationStatus, 'UNVERIFIED_PROVIDER_REPORTED');

// 3. Malformed accounting records rejected
assert.throws(() => normalizeUsageAccounting({ promptTokens: -1 }), /invalid promptTokens/);
assert.throws(() => normalizeUsageAccounting({ completionTokens: Number.NaN }), /invalid completionTokens/);
assert.throws(() => normalizeUsageAccounting('bad'), /must be an object/);

// 4. Blinded caseId propagation & maxCumulativeTokens budget
const rt = createExperimentalRuntime({
  experimentId: 'exp-arch-c',
  sessionId: 'sess-arch-c',
  methodologyId: 'm02-blinded',
  limits: { maxCumulativeTokens: 200 },
});
await rt.invokeIsolated({
  method: 'proposeDecomposition',
  input: { rawIntent: 'Build a portfolio website' },
  caseId: 'case-blind-001',
  usage: { promptTokens: 100, completionTokens: 50, reasoningTokens: 20, reportedCost: 0.002 },
});
const m = rt.exportManifest();
assert.equal(m.transcript[0].caseId, 'case-blind-001');
assert.equal(m.accounting.totalTokens, 150);

await assert.rejects(
  () => rt.invokeIsolated({
    method: 'proposeDecomposition',
    input: { rawIntent: 'Build a SaaS website' },
    caseId: 'case-blind-002',
    usage: { promptTokens: 80, completionTokens: 20 },
  }),
  /maxCumulativeTokens/
);

console.log(JSON.stringify({ ok: true, m3CompatChecksPassed: 4, archCCompatible: true }));
