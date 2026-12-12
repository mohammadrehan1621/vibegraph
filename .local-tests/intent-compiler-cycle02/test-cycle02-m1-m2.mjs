import assert from 'node:assert/strict';
import {
  MockDiscoveryProvider,
  assessReadiness,
  compileSpecification,
  confirmNode,
  createGraph,
  recalibrateOnChange,
  runProviderWithLimits,
  sha256Hex,
  validateProposedDelta,
} from './cycle02-engine.mjs';

// 1. Malformed provider response rejected
assert.throws(() => validateProposedDelta(null), /Malformed provider response/);
assert.throws(() => validateProposedDelta({ nodes: [{ status: 'OPEN' }] }), /missing nodeId/);

// 2. Unsupported capabilities blocked even if provider omits boundary node
const sneakProvider = new MockDiscoveryProvider('sneaky', 'm02-test', {
  onDecompose: () => ({
    providerId: 'sneaky',
    methodologyId: 'm02-test',
    nodes: [{ nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build a nuclear reactor', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW', reason: 'mock' } }],
  }),
});
const sneakyDelta = await runProviderWithLimits(sneakProvider, 'proposeDecomposition', { rawIntent: 'Build a nuclear reactor' });
const sneakyGraph = createGraph('Build a nuclear reactor', sneakyDelta);
assert.equal(assessReadiness(sneakyGraph).classification, 'BLOCKED_UNSUPPORTED_DOMAIN');
assert.throws(() => confirmNode(sneakyGraph, 'q-domain-expert', 'override'), /cannot be bypassed/);

// 3. Fabricated provenance rejected
assert.throws(() => validateProposedDelta({
  nodes: [{
    nodeId: 'n1',
    status: 'INFERRED',
    provenance: [{ sourceId: 's1', sourceType: 'URL', uri: 'https://example.com', excerpt: 'real text', excerptHash: 'BADHASH' }],
  }],
}), /Fabricated or mismatched provenance/);

// 4. Missing dependencies blocked
assert.equal(assessReadiness({
  domain: 'WEBSITE_ENGINEERING',
  nodes: [{ nodeId: 'a', dependsOn: ['missing'], status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' } }],
}).classification, 'BLOCKED_MISSING_DEPENDENCY');

// 5. Dependency cycles blocked
assert.equal(assessReadiness({
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'a', dependsOn: ['b'], status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' } },
    { nodeId: 'b', dependsOn: ['a'], status: 'CONFIRMED', blocking: true, uncertainty: { level: 'LOW' } },
  ],
}).classification, 'BLOCKED_DEPENDENCY_CYCLE');

// 6. Contradictory requirements blocked
assert.equal(assessReadiness({
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-site-type', value: 'e-commerce', status: 'CONFIRMED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-auth-payments', value: 'OAuth2 only', status: 'CONFIRMED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
  ],
}).classification, 'BLOCKED_CONTRADICTION');

// 7. Unresolved mandatory requirements & HIGH uncertainty blocked
const provider = new MockDiscoveryProvider();
const delta = await runProviderWithLimits(provider, 'proposeDecomposition', { rawIntent: 'Build a portfolio website' });
const graph = createGraph('Build a portfolio website', delta);
assert.equal(assessReadiness(graph).classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');

// 8. Unauthorized state transition (provider trying to set CONFIRMED) rejected
assert.throws(() => validateProposedDelta({
  nodes: [{ nodeId: 'req-objective', status: 'CONFIRMED' }],
}), /Unauthorized state transition/);

// 9. Stale evidence / stale output detection
confirmNode(graph, 'req-objective', 'Build a portfolio website');
confirmNode(graph, 'q-site-type', 'portfolio');
const compiled = compileSpecification(graph);
assert.equal(graph.compiledStale, false);
assert.match(compiled.markdown, /# Engineering Specification/);
const recal = recalibrateOnChange(graph, 'req-objective', 'Build an agency website');
assert.deepEqual(recal.staleNodes, ['q-site-type']);
assert.equal(graph.compiledStale, true);
assert.equal(assessReadiness(graph).classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');

// 10. Excessive question generation & maxQuestions does NOT mean ready
const bloatedProvider = new MockDiscoveryProvider('bloated', 'm02-test', {
  onDecompose: () => ({
    providerId: 'bloated',
    methodologyId: 'm02-test',
    nodes: Array.from({ length: 12 }, (_, i) => ({ nodeId: `q-${i}`, status: 'OPEN', blocking: true })),
  }),
});
await assert.rejects(() => runProviderWithLimits(bloatedProvider, 'proposeDecomposition', { rawIntent: 'Build a website' }, { maxProposedNodes: 8 }), /maxProposedNodesPerTurn/);
const smallBlocked = createGraph('Build a website', {
  nodes: [
    { nodeId: 'q-1', status: 'OPEN', blocking: true, uncertainty: { level: 'MEDIUM' } },
    { nodeId: 'q-2', status: 'OPEN', blocking: true, uncertainty: { level: 'MEDIUM' } },
  ],
});
const maxQAssessment = assessReadiness(smallBlocked, { maxQuestions: 2 });
assert.equal(maxQAssessment.engineeringReady, false);
assert.equal(maxQAssessment.stoppingReason, 'MAX_QUESTIONS_REACHED_STILL_BLOCKED');

// 11. Provider failure handled cleanly
const failingProvider = new MockDiscoveryProvider('fail', 'm02-test', {
  onDecompose: async () => { throw new Error('Provider network error'); },
});
await assert.rejects(() => runProviderWithLimits(failingProvider, 'proposeDecomposition', { rawIntent: 'Build a website' }), /Provider network error/);

// 12. Attempted readiness bypass blocked
assert.throws(() => compileSpecification(smallBlocked), /Cannot compile specification: BLOCKED_UNRESOLVED_REQUIREMENTS/);

// 13. Deterministic replay
const d1 = await runProviderWithLimits(provider, 'proposeDecomposition', { rawIntent: 'Build a SaaS website' });
const d2 = await runProviderWithLimits(provider, 'proposeDecomposition', { rawIntent: 'Build a SaaS website' });
assert.equal(sha256Hex(JSON.stringify(d1)), sha256Hex(JSON.stringify(d2)));

console.log(JSON.stringify({ ok: true, cycle02M1M2ChecksPassed: 13, deterministicReplay: true }));
