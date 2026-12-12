import assert from 'node:assert/strict';
import {
  MockDiscoveryProvider,
  assessReadiness,
  compileSpecification,
  runProviderWithLimits,
  sha256Hex,
  validateProposedDelta,
} from './cycle02-engine.mjs';
import { createM3ExperimentSession } from './m3-interface-spec.mjs';

// A1. Cooperative timeout enforced
const slowProvider = new MockDiscoveryProvider('slow', 'm02-test', {
  onDecompose: () => new Promise((resolve) => setTimeout(() => resolve({ nodes: [] }), 200)),
});
await assert.rejects(() => runProviderWithLimits(slowProvider, 'proposeDecomposition', { rawIntent: 'Build a website' }, { timeoutMs: 25 }), /Provider timeout/);

// A2. Oversized excerpt & oversized payload rejected
const bigExcerpt = 'x'.repeat(5000);
assert.throws(() => validateProposedDelta({
  nodes: [{ nodeId: 'n1', status: 'OPEN', provenance: [{ sourceId: 's1', sourceType: 'DOC', uri: 'local://a', excerpt: bigExcerpt, excerptHash: sha256Hex(bigExcerpt) }] }],
}), /excerpt exceeds/);
assert.throws(() => validateProposedDelta({
  nodes: [{ nodeId: 'n1', status: 'OPEN', extra: 'y'.repeat(70000) }],
}), /maxPayloadBytes/);

// A3. Duplicate nodeId in proposal & graph rejected
assert.throws(() => validateProposedDelta({
  nodes: [{ nodeId: 'dup', status: 'OPEN' }, { nodeId: 'dup', status: 'OPEN' }],
}), /Duplicate nodeId/);
assert.equal(assessReadiness({
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'dup', status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' } },
    { nodeId: 'dup', status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' } },
  ],
}).classification, 'BLOCKED_DUPLICATE_NODE_ID');

// A4. Stale provenance & conflicting evidence blocked
assert.equal(assessReadiness({
  domain: 'WEBSITE_ENGINEERING',
  nodes: [{ nodeId: 'n1', status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' }, provenance: [{ stale: true }] }],
}).classification, 'BLOCKED_STALE_PROVENANCE');
assert.equal(assessReadiness({
  domain: 'WEBSITE_ENGINEERING',
  nodes: [{ nodeId: 'n1', status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' }, provenance: [{ conflictsWith: 'n2' }] }],
}).classification, 'BLOCKED_CONFLICTING_EVIDENCE');

// A5. Corrupted persisted state blocked
assert.equal(assessReadiness({ nodes: [null] }).classification, 'BLOCKED_EMPTY_OR_CORRUPT_GRAPH');
assert.throws(() => compileSpecification({ nodes: [null] }), /BLOCKED_EMPTY_OR_CORRUPT_GRAPH/);

// A6. M3 experimental interface session & deterministic evidence export
const session = createM3ExperimentSession({ methodologyId: 'm02-test', modelIdentity: { name: 'mock-replay', version: '1.0.0' } });
const mock = new MockDiscoveryProvider('mock-1', 'm02-test');
await session.invoke(mock, 'proposeDecomposition', { rawIntent: 'Build a portfolio website' });
const ev = session.exportEvidence();
assert.equal(ev.accounting.invocations, 1);
assert.equal(ev.transcript.length, 1);
assert.equal(ev.evidenceHash.length, 64);

console.log(JSON.stringify({ ok: true, adversarialChecksPassed: 6, m3InterfaceVerified: true }));
