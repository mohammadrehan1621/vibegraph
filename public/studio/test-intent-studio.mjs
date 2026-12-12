import assert from 'node:assert/strict';
import {
  answerNode,
  assessNecessity,
  compileEngineeringPrompt,
  importProjectJson,
  decomposeIntent,
  detectCycle,
  recalibrateOnChange,
  rejectNode,
} from './intent-compiler-engine.mjs';

// Scenario A: Portfolio
const gA = decomposeIntent('Build me a portfolio website');
assert.equal(gA.nodes.find((n) => n.nodeId === 'q-site-type').status, 'INFERRED');
assert.equal(assessNecessity(gA).engineeringReady, false); // INFERRED != CONFIRMED

// Scenario B: Business
const gB = decomposeIntent('Build me a business website');
assert.equal(gB.nodes.find((n) => n.nodeId === 'q-site-type').value, 'business');

// Scenario C: E-commerce
const gC = decomposeIntent('Build me an e-commerce store');
assert.equal(gC.nodes.find((n) => n.nodeId === 'q-site-type').value, 'e-commerce');

// Scenario D: Portfolio -> E-commerce recalibration
answerNode(gA, 'q-site-type', 'portfolio');
answerNode(gA, 'q-auth-payments', 'None (static)');
assert.equal(assessNecessity(gA).engineeringReady, true);
const { staleNodes } = recalibrateOnChange(gA, 'q-site-type', 'e-commerce');
assert.deepEqual(staleNodes, ['q-auth-payments', 'q-hosting']);
assert.equal(assessNecessity(gA).engineeringReady, false);
assert.equal(compileEngineeringPrompt(gA).classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');

// Scenario E: Unfamiliar industry with untrusted research fixture
const gE = decomposeIntent('Build a cryogenic telemetry controller', {
  domainPackage: { domainId: 'cryo-telemetry', retrievedAt: '2026-12-12T00:00:00Z' },
});
assert.equal(gE.nodes.some((n) => n.nodeId === 'q-domain-expert' && n.untrustedData === true), true);

// Cycle detection & rejection
assert.equal(detectCycle([{ nodeId: 'a', dependsOn: ['b'] }, { nodeId: 'b', dependsOn: ['a'] }]), true);
rejectNode(gB, 'q-hosting');
assert.equal(gB.nodes.find((n) => n.nodeId === 'q-hosting').status, 'REJECTED');

// Deterministic export
const p1 = compileEngineeringPrompt(gA);
const p2 = compileEngineeringPrompt(gA);
assert.deepEqual(p1, p2);

// 5 hardening defect checks:
// 1. Empty or invalid option ('banana') rejected
assert.throws(() => answerNode(gA, 'q-site-type', '   '), /must be non-empty/);
assert.throws(() => answerNode(gA, 'q-site-type', 'banana'), /Invalid option/);
// 2. E-commerce + static-only or OAuth2-only payment contradiction blocked
answerNode(gA, 'q-auth-payments', 'OAuth2 only');
assert.equal(assessNecessity(gA).classification, 'BLOCKED_CONTRADICTION');
// 3. Unfamiliar industry without domainPackage cannot be bypassed by manual confirmation
const gUnk = decomposeIntent('Build a quantum cryogenic controller');
assert.throws(() => answerNode(gUnk, 'q-domain-expert', 'override'), /cannot be bypassed/);
// 4. Missing dependency & cyclic graph blocked in assessNecessity
assert.equal(assessNecessity({ nodes: [{ nodeId: 'a', dependsOn: ['missing'], status: 'CONFIRMED', blocking: true }] }).classification, 'BLOCKED_MISSING_DEPENDENCY');
assert.equal(assessNecessity({ nodes: [{ nodeId: 'a', dependsOn: ['b'], status: 'CONFIRMED', blocking: true }, { nodeId: 'b', dependsOn: ['a'], status: 'CONFIRMED', blocking: true }] }).classification, 'BLOCKED_DEPENDENCY_CYCLE');
// 5. Objective change updates rawIntent & blocks unsupported domain transition
answerNode(gA, 'req-objective', 'Build a new SaaS');
assert.equal(gA.rawIntent, 'Build a new SaaS');
answerNode(gA, 'req-objective', 'Build a quantum cryogenic controller');
assert.equal(assessNecessity(gA).engineeringReady, false);

// 6. Empty graph blocked
assert.equal(assessNecessity({ nodes: [] }).classification, 'BLOCKED_EMPTY_GRAPH');
assert.equal(assessNecessity(null).classification, 'BLOCKED_EMPTY_GRAPH');

// 7. importProjectJson validation
assert.throws(() => importProjectJson('{bad'), /Invalid JSON/);
assert.throws(() => importProjectJson(JSON.stringify({ nodes: [] })), /non-empty/);
assert.throws(() => importProjectJson(JSON.stringify({ nodes: [{ nodeId: 'a', dependsOn: ['missing'] }] })), /Missing dependency/);
assert.throws(() => importProjectJson(JSON.stringify({ domain: 'UNSUPPORTED_NON_WEBSITE', nodes: [{ nodeId: 'a' }] })), /capability boundary/);
const validImported = importProjectJson(JSON.stringify(gB));
assert.equal(validImported.nodes.length, gB.nodes.length);

console.log(JSON.stringify({ ok: true, scenariosAtoE: true, all5HardeningChecksPassed: true, alpha012ChecksPassed: true, deterministicExport: true }));
