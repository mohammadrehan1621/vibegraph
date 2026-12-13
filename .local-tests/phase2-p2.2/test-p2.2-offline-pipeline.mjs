import assert from 'node:assert/strict';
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

// 1. Reject list_presets, register_task_contract, and run_gate_check without command
for (const badGate of [
  { gateId: 'g1', title: 'X', mandatory: true, dependsOn: [], tool: 'list_presets' },
  { gateId: 'g1', title: 'X', mandatory: true, dependsOn: [], tool: 'register_task_contract' },
  { gateId: 'g1', title: 'X', mandatory: true, dependsOn: [], tool: 'run_gate_check' },
]) {
  const c = compileIntentGraphToContract({ taskId: 't1', projectDir: '.', scope: 's', graph, gateBindings: [badGate] });
  assert.throws(() => ingestCompiledContract(c), /not authorized|requires non-empty command/);
}

// 2. Reject mutated contract after compilation
const validCompiled = compileIntentGraphToContract({
  taskId: 't-dry',
  projectDir: '.',
  scope: 's',
  graph,
  gateBindings: [
    { gateId: 'g1-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' },
    { gateId: 'g2-test', title: 'Test', mandatory: true, dependsOn: ['g1-build'], tool: 'run_gate_check', command: 'npm test' },
    { gateId: 'g3-opt', title: 'Opt', mandatory: false, dependsOn: ['g1-build'], tool: 'audit_accessibility' },
  ],
});
const mutated = structuredClone(validCompiled);
mutated.contractPayload.scope = 'tampered';
assert.throws(() => ingestCompiledContract(mutated), /contractHash mismatch/);

// 3. Linear & branching gate dependencies, dependency bypass blocked, duplicate receipt blocked
const sim = createOfflinePipelineDryRun(validCompiled);
const b = { simulationId: sim.simulationId, contractHash: validCompiled.contractHash };
assert.equal(sim.getNextAuthorizedAction().gateId, 'g1-build');
assert.throws(() => sim.recordSyntheticReceipt({ ...b, gateId: 'g2-test', receiptId: 'r1', status: 'PASS', tool: 'run_gate_check', command: 'npm test', dependencyGenerations: { 'g1-build': 0 } }), /Dependency bypass blocked/);
sim.recordSyntheticReceipt({ ...b, gateId: 'g1-build', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'npm run build' });
assert.throws(() => sim.recordSyntheticReceipt({ ...b, gateId: 'g2-test', receiptId: 'r1', status: 'PASS', tool: 'run_gate_check', command: 'npm test', dependencyGenerations: { 'g1-build': 1 } }), /Duplicate or replayed/);

// 4. Mandatory gate failure & premature completion blocked; optional gate does not block
sim.recordSyntheticReceipt({ ...b, gateId: 'g2-test', receiptId: 'r2', status: 'FAIL', tool: 'run_gate_check', command: 'npm test', dependencyGenerations: { 'g1-build': 1 } });
assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_INCOMPLETE_OR_FAILED');
sim.recordSyntheticReceipt({ ...b, gateId: 'g2-test', receiptId: 'r3', status: 'PASS', tool: 'run_gate_check', command: 'npm test', dependencyGenerations: { 'g1-build': 1 } });
const done = sim.assessDryRunCompletion();
assert.equal(done.classification, 'DRY_RUN_COMPLETE_SIMULATED');
assert.equal(done.actualVerifiedComplete, false);

console.log(JSON.stringify({ ok: true, p22ChecksPassed: 4, actualVerifiedComplete: false }));
