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

// 1. Invalid requirement status rejected
const badStatus = validGraph();
badStatus.nodes[1].status = 'BOGUS';
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: badStatus, gateBindings: validGates() }), /Invalid requirement status/);

// 2. Missing/invalid uncertainty metadata rejected
const noUnc = validGraph();
delete noUnc.nodes[1].uncertainty;
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: noUnc, gateBindings: validGates() }), /Missing or invalid uncertainty/);

// 3. Unknown domain classification rejected
const badDom = validGraph();
badDom.domain = 'UNKNOWN_DOMAIN';
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: badDom, gateBindings: validGates() }), /Unknown or unsupported domain/);

// 4. Missing primary objective rejected
const noObj = validGraph();
noObj.nodes = [{ ...noObj.nodes[1], dependsOn: [] }];
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: noObj, gateBindings: validGates() }), /Missing primary objective/);

// 5. Inconsistent objective and rawIntent rejected
const mismatchObj = validGraph();
mismatchObj.nodes[0].value = 'Build an agency website';
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: mismatchObj, gateBindings: validGates() }), /Inconsistent primary objective/);

// 6. Invalid command-binding data type rejected
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: validGraph(), gateBindings: [{ gateId: 'g1', title: 'X', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 12345 }] }), /command must be a string/);

// 7. Canonical hash sensitivity: rawIntent, sourceId/uri, optional node value
const gA = validGraph();
gA.nodes[0].provenance = [{ sourceId: 's1', sourceType: 'DOC', uri: 'local://a', excerpt: 'WCAG', excerptHash: sha256Hex('WCAG') }];
gA.nodes.push({ nodeId: 'q-opt', value: 'v1', status: 'OPEN', blocking: false, dependsOn: [], uncertainty: { level: 'LOW' } });
const cA = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: gA, gateBindings: validGates() });

const gB = structuredClone(gA);
gB.nodes[0].provenance[0].sourceId = 's2';
const cB = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: gB, gateBindings: validGates() });
assert.notEqual(cA.contractHash, cB.contractHash);

const gC = structuredClone(gA);
gC.nodes[2].value = 'v2';
const cC = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: gC, gateBindings: validGates() });
assert.notEqual(cA.contractHash, cC.contractHash);

console.log(JSON.stringify({ ok: true, p21ClosureChecksPassed: 7 }));
