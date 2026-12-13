import assert from 'node:assert/strict';
import { sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from './p2_1-contract-bridge.mjs';

const validGraph = () => ({
  rawIntent: 'Build a portfolio website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'req-objective', value: 'Build a portfolio website', status: 'CONFIRMED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-site-type', value: 'portfolio', status: 'CONFIRMED', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'LOW' } },
  ],
});
const validGates = () => [{ gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' }];

// 1. Unknown verification tool rejected
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: validGraph(), gateBindings: [{ gateId: 'g1', title: 'X', mandatory: true, dependsOn: [], tool: 'evil_tool' }] }), /unknown tool/);

// 2. Nonexistent gate dependency rejected
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: validGraph(), gateBindings: [{ gateId: 'g1', title: 'X', mandatory: true, dependsOn: ['missing'], tool: 'run_command', command: 'echo ok' }] }), /nonexistent gate/);

// 3. Self-referencing gate dependency rejected
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: validGraph(), gateBindings: [{ gateId: 'g1', title: 'X', mandatory: true, dependsOn: ['g1'], tool: 'run_command', command: 'echo ok' }] }), /cannot depend on itself/);

// 4. Confirmed requirement with null value rejected
const nullValGraph = validGraph();
nullValGraph.nodes[0].value = null;
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: nullValGraph, gateBindings: validGates() }), /non-empty string value/);

// 5. Unsupported raw intent with inconsistent domain metadata rejected
const badDomainGraph = validGraph();
badDomainGraph.rawIntent = 'Build a nuclear reactor';
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: badDomainGraph, gateBindings: validGates() }), /unsupported rawIntent domain/);

// 6. Nonblocking HIGH-uncertainty requirement rejected
const highUncGraph = validGraph();
highUncGraph.nodes.push({ nodeId: 'q-opt', value: 'maybe', status: 'CONFIRMED', blocking: false, dependsOn: [], uncertainty: { level: 'HIGH' } });
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: highUncGraph, gateBindings: validGates() }), /HIGH uncertainty/);

// 7. Malformed evidence provenance rejected
const badProvGraph = validGraph();
badProvGraph.nodes[0].provenance = [{ sourceId: 's1', sourceType: 'URL', uri: 'https://example.com', excerpt: 'abc', excerptHash: 'BAD' }];
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: badProvGraph, gateBindings: validGates() }), /Fabricated or mismatched provenance/);

// 8. Task identifier '..' rejected
assert.throws(() => compileIntentGraphToContract({ taskId: '..', projectDir: '.', scope: 's', graph: validGraph(), gateBindings: validGates() }), /Invalid or unsafe taskId/);

// 9. Numeric requiredArtifacts entry rejected
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: validGraph(), gateBindings: [{ gateId: 'g1', title: 'X', mandatory: true, dependsOn: [], tool: 'run_command', command: 'echo ok', requiredArtifacts: [123] }] }), /array of non-empty strings/);

// 10. Requirement dependencies & provenance changes alter contractHash
const g1 = validGraph();
const g2 = validGraph();
g2.nodes[1].dependsOn = [];
const c1 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: g1, gateBindings: validGates() });
const c2 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: g2, gateBindings: validGates() });
assert.notEqual(c1.contractHash, c2.contractHash);

const g3 = validGraph();
g3.nodes[0].provenance = [{ sourceId: 's1', sourceType: 'DOC', uri: 'local://spec', excerpt: 'WCAG', excerptHash: sha256Hex('WCAG') }];
const c3 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: g3, gateBindings: validGates() });
assert.notEqual(c1.contractHash, c3.contractHash);

console.log(JSON.stringify({ ok: true, p21HardeningCounterexamplesPassed: 10 }));
