import assert from 'node:assert/strict';
import {
  answerNode,
  assessNecessity,
  compileEngineeringPrompt,
  decomposeIntent,
  importProjectJson,
  recalibrateOnChange,
} from '../public/studio/intent-compiler-engine.mjs';

// 1. Generic website intentions stay supported and require clarification
for (const intent of ['Build me a website', 'Make a website', 'I need a website']) {
  const g = decomposeIntent(intent);
  assert.equal(g.nodes.some((n) => Boolean(n.unsupportedDomain)), false, `${intent} must not be unsupported`);
  const siteType = g.nodes.find((n) => n.nodeId === 'q-site-type');
  assert.equal(siteType.status, 'UNRESOLVED');
  assert.equal(siteType.value, null);
  assert.equal(assessNecessity(g).engineeringReady, false);
}

// 2. Specific website intentions trigger expected discovery inference
assert.equal(decomposeIntent('Create a portfolio website').nodes.find((n) => n.nodeId === 'q-site-type').value, 'portfolio');
assert.equal(decomposeIntent('Build an online store').nodes.find((n) => n.nodeId === 'q-site-type').value, 'e-commerce');
assert.equal(decomposeIntent('Create a business website').nodes.find((n) => n.nodeId === 'q-site-type').value, 'business');

// 3. Genuinely unsupported intentions retain blocking capability boundary
for (const intent of ['Build an operating system', 'Build a desktop trading bot']) {
  const g = decomposeIntent(intent);
  const boundary = g.nodes.find((n) => n.nodeId === 'q-domain-expert');
  assert.ok(boundary && boundary.unsupportedDomain && boundary.blocking, `${intent} must keep blocking boundary`);
  assert.throws(() => answerNode(g, 'q-domain-expert', 'override'), /cannot be bypassed/);
  assert.equal(assessNecessity(g).engineeringReady, false);
}

// 4. Supported -> Unsupported transition activates blocking boundary
const gSup = decomposeIntent('Build me a website');
answerNode(gSup, 'q-site-type', 'portfolio');
answerNode(gSup, 'q-auth-payments', 'None (static)');
assert.equal(assessNecessity(gSup).engineeringReady, true);
recalibrateOnChange(gSup, 'req-objective', 'Build an operating system');
assert.equal(gSup.nodes.some((n) => n.unsupportedDomain && n.blocking), true);
assert.equal(assessNecessity(gSup).engineeringReady, false);

// 5. Unsupported -> Supported reconciliation helper matches StudioPage logic
const gUnsupp = decomposeIntent('Build an operating system');
const freshSupported = decomposeIntent('build me a website');
assert.equal(freshSupported.nodes.some((n) => Boolean(n.unsupportedDomain)), false);
assert.equal(gUnsupp.nodes.some((n) => Boolean(n.unsupportedDomain)), true);
const p1 = compileEngineeringPrompt(freshSupported);
assert.equal(p1.classification, 'BLOCKED_UNRESOLVED_REQUIREMENTS');
assert.doesNotThrow(() => importProjectJson(JSON.stringify(freshSupported)));

console.log(JSON.stringify({ ok: true, studioClassificationAndReconciliationPassed: true }));
