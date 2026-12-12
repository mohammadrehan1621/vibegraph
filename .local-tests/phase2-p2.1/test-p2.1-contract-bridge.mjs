import assert from 'node:assert/strict';
import { confirmNode, createGraph } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from './p2_1-contract-bridge.mjs';

const validGraph = createGraph('Build a portfolio website', {
  nodes: [
    { nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build a portfolio website', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-site-type', type: 'QUESTION', value: null, status: 'OPEN', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'MEDIUM' } },
  ],
});
confirmNode(validGraph, 'req-objective', 'Build a portfolio website');
confirmNode(validGraph, 'q-site-type', 'portfolio');

const gates = [
  { gateId: 'g-build', title: 'Build Gate', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' },
];

// 1. Valid graph compilation & schema compatibility
const res = compileIntentGraphToContract({
  taskId: 'p21-task-01',
  projectDir: '/tmp/project',
  scope: 'Portfolio website',
  graph: validGraph,
  gateBindings: gates,
});
assert.equal(res.contractPayload.taskId, 'p21-task-01');
assert.equal(res.contractPayload.gates.length, 1);
assert.equal(res.traceability.every((t) => t.representedInContract), true);
assert.equal(res.contractHash.length, 64);

// 2. Deterministic compilation regardless of node order
const reversedGraph = { ...validGraph, nodes: [...validGraph.nodes].reverse() };
const res2 = compileIntentGraphToContract({
  taskId: 'p21-task-01',
  projectDir: '/tmp/project',
  scope: 'Portfolio website',
  graph: reversedGraph,
  gateBindings: gates,
});
assert.equal(res.contractHash, res2.contractHash);

// 3. False ENGINEERING_READY label rejected
const blockedGraph = { ...validGraph, classification: 'ENGINEERING_READY', nodes: [{ nodeId: 'q-1', status: 'OPEN', blocking: true, uncertainty: { level: 'MEDIUM' } }] };
assert.throws(
  () => compileIntentGraphToContract({ taskId: 'p21-task-02', projectDir: '/tmp/p', scope: 's', graph: blockedGraph, gateBindings: gates }),
  /Fail-closed compilation rejected: BLOCKED_UNRESOLVED_REQUIREMENTS/
);

// 4. Unsupported domain rejected
const unsupGraph = createGraph('Build a nuclear reactor', {
  nodes: [{ nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build a nuclear reactor', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } }],
});
assert.throws(
  () => compileIntentGraphToContract({ taskId: 'p21-task-03', projectDir: '/tmp/p', scope: 's', graph: unsupGraph, gateBindings: gates }),
  /BLOCKED_UNSUPPORTED_DOMAIN/
);

// 5. Missing mandatory gate or missing run_command rejected
assert.throws(
  () => compileIntentGraphToContract({ taskId: 'p21-task-04', projectDir: '/tmp/p', scope: 's', graph: validGraph, gateBindings: [] }),
  /Missing mandatory verification gates/
);
assert.throws(
  () => compileIntentGraphToContract({ taskId: 'p21-task-05', projectDir: '/tmp/p', scope: 's', graph: validGraph, gateBindings: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_command' }] }),
  /requires non-empty command/
);

// 6. Unsafe taskId rejected
assert.throws(
  () => compileIntentGraphToContract({ taskId: '../evil', projectDir: '/tmp/p', scope: 's', graph: validGraph, gateBindings: gates }),
  /Invalid or unsafe taskId/
);

console.log(JSON.stringify({ ok: true, p21ChecksPassed: 6, deterministicHash: res.contractHash }));
