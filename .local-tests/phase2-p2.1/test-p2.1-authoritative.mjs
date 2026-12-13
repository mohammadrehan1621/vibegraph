import assert from 'node:assert/strict';
import { sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { CANONICAL_TOOLS_LOADED_FROM_INVENTORY, compileIntentGraphToContract } from './p2_1-contract-bridge.mjs';

assert.equal(CANONICAL_TOOLS_LOADED_FROM_INVENTORY, true, 'Must load authoritative mcp-server/tool-inventory.json');

const validGraph = () => ({
  rawIntent: 'Build a portfolio website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'req-objective', value: 'Build a portfolio website', status: 'CONFIRMED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-site-type', value: 'portfolio', status: 'CONFIRMED', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'LOW' } },
  ],
});
const validGates = () => [{ gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' }];

// 1. Nonblocking OPEN primary objective rejected
const openObj = validGraph();
openObj.nodes[0].blocking = false;
openObj.nodes[0].status = 'OPEN';
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: openObj, gateBindings: validGates() }), /must be blocking and CONFIRMED/);

// 2. Missing blocking metadata rejected
const noBlocking = validGraph();
delete noBlocking.nodes[1].blocking;
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: noBlocking, gateBindings: validGates() }), /Missing or invalid blocking metadata/);

// 3. Empty-string dependsOn rejected
const emptyDep = validGraph();
emptyDep.nodes[1].dependsOn = [''];
assert.throws(() => compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: emptyDep, gateBindings: validGates() }), /Invalid dependsOn entry/);

// 4. Uncertainty & blocking changes alter contractHash
const g1 = validGraph();
g1.nodes.push({ nodeId: 'q-opt', value: 'v1', status: 'OPEN', blocking: false, dependsOn: [], uncertainty: { level: 'LOW' } });
const c1 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: g1, gateBindings: validGates() });
const g2 = structuredClone(g1);
g2.nodes[2].uncertainty = { level: 'MEDIUM' };
const c2 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: g2, gateBindings: validGates() });
assert.notEqual(c1.contractHash, c2.contractHash);

// 5. Reordered equivalent provenance records produce identical contractHash
const pA = { sourceId: 's1', sourceType: 'DOC', uri: 'local://a', excerpt: 'A', excerptHash: sha256Hex('A') };
const pB = { sourceId: 's2', sourceType: 'DOC', uri: 'local://b', excerpt: 'B', excerptHash: sha256Hex('B') };
const gp1 = validGraph();
gp1.nodes[0].provenance = [pA, pB];
const gp2 = validGraph();
gp2.nodes[0].provenance = [pB, pA];
const cp1 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: gp1, gateBindings: validGates() });
const cp2 = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph: gp2, gateBindings: validGates() });
assert.equal(cp1.contractHash, cp2.contractHash);

console.log(JSON.stringify({ ok: true, p21AuthoritativeChecksPassed: 6 }));
