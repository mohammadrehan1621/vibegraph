import assert from 'node:assert/strict';
import { sha256Hex } from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from '../phase2-p2.1/p2_1-contract-bridge.mjs';
import { createOfflinePipelineDryRun, ingestCompiledContract } from './p2_2-offline-pipeline.mjs';

const graph = {
  rawIntent: 'Build a portfolio website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'req-objective', value: 'Build a portfolio website', status: 'CONFIRMED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-site-type', value: 'portfolio', status: 'CONFIRMED', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'LOW' } },
  ],
};

// 1. Transitive invalidation & no auto-restore after upstream recovery
const compiled = compileIntentGraphToContract({
  taskId: 't-int',
  projectDir: '.',
  scope: 's',
  graph,
  gateBindings: [
    { gateId: 'g1-opt', title: 'Opt Pre', mandatory: false, dependsOn: [], tool: 'run_command', command: 'echo pre' },
    { gateId: 'g2-mid', title: 'Mid', mandatory: true, dependsOn: ['g1-opt'], tool: 'run_command', command: 'echo mid' },
    { gateId: 'g3-leaf', title: 'Leaf', mandatory: true, dependsOn: ['g2-mid'], tool: 'run_gate_check', command: 'echo leaf' },
  ],
});
const sim = createOfflinePipelineDryRun(compiled);
const b = { simulationId: sim.simulationId, contractHash: compiled.contractHash };
sim.recordSyntheticReceipt({ ...b, gateId: 'g1-opt', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'echo pre' });
sim.recordSyntheticReceipt({ ...b, gateId: 'g2-mid', receiptId: 'r2', status: 'PASS', tool: 'run_command', command: 'echo mid', dependencyGenerations: { 'g1-opt': 1 } });
sim.recordSyntheticReceipt({ ...b, gateId: 'g3-leaf', receiptId: 'r3', status: 'PASS', tool: 'run_gate_check', command: 'echo leaf', dependencyGenerations: { 'g2-mid': 1 } });
assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_COMPLETE_SIMULATED');

sim.recordSyntheticReceipt({ ...b, gateId: 'g1-opt', receiptId: 'r4', status: 'STALE', tool: 'run_command', command: 'echo pre' });
assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_INCOMPLETE_OR_FAILED');
sim.recordSyntheticReceipt({ ...b, gateId: 'g1-opt', receiptId: 'r5', status: 'PASS', tool: 'run_command', command: 'echo pre' });
assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_INCOMPLETE_OR_FAILED');

// 2. Complete contract ingestion rejections
const makeBad = (gates) => {
  const payload = { taskId: 't', projectDir: '.', scope: 's', mandatoryRequirements: ['req-objective: x'], gates };
  return { contractPayload: payload, contractHash: sha256Hex(JSON.stringify(payload)), traceability: [{ nodeId: 'req-objective', provenance: [] }], traceabilityDigest: 'X' };
};
assert.throws(() => ingestCompiledContract(makeBad([
  { gateId: 'g1', mandatory: true, dependsOn: [], tool: 'run_command', command: 'a' },
  { gateId: 'g1', mandatory: true, dependsOn: [], tool: 'run_command', command: 'b' },
])), /Duplicate gateId/);
assert.throws(() => ingestCompiledContract(makeBad([
  { gateId: 'g1', mandatory: false, dependsOn: [], tool: 'run_command', command: 'a' },
])), /at least one mandatory/);
assert.throws(() => ingestCompiledContract(makeBad([
  { gateId: 'g1', mandatory: true, dependsOn: ['g2'], tool: 'run_command', command: 'a' },
  { gateId: 'g2', mandatory: true, dependsOn: ['g1'], tool: 'run_command', command: 'b' },
])), /cycle detected/);

// 3. Synthetic receipt binding mismatches & session isolation
const sim2 = createOfflinePipelineDryRun(compiled);
const b2 = { simulationId: sim2.simulationId, contractHash: compiled.contractHash };
assert.throws(() => sim2.recordSyntheticReceipt({ ...b2, gateId: 'g1-opt', receiptId: 'x1', status: 'PASS', simulationId: sim.simulationId, tool: 'run_command' }), /simulationId mismatch/);
assert.throws(() => sim2.recordSyntheticReceipt({ ...b2, gateId: 'g1-opt', receiptId: 'x2', status: 'PASS', tool: 'run_gate_check' }), /tool mismatch/);
assert.throws(() => sim2.recordSyntheticReceipt({ ...b2, gateId: 'g1-opt', receiptId: 'x3', status: 'PASS', tool: 'run_command', command: 'wrong' }), /command binding mismatch/);

console.log(JSON.stringify({ ok: true, p22StateIntegrityChecksPassed: 3 }));
