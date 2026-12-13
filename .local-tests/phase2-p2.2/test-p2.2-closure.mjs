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
const compiled = compileIntentGraphToContract({
  taskId: 't-cl',
  projectDir: '.',
  scope: 's',
  graph,
  gateBindings: [
    { gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_command', command: 'echo 1' },
    { gateId: 'g2', title: 'G2', mandatory: true, dependsOn: ['g1'], tool: 'run_gate_check', command: 'echo 2' },
  ],
});

// 1. Missing traceability rejected
const noTrace = structuredClone(compiled);
delete noTrace.traceability;
assert.throws(() => ingestCompiledContract(noTrace), /Missing required traceability/);

// 2. Empty-string provenance array rejected
const badProv = structuredClone(compiled);
badProv.traceability[0].provenance = [''];
assert.throws(() => ingestCompiledContract(badProv), /Invalid or empty provenance/);

// 3. Modified traceability rejected without digest verification
const modTrace = structuredClone(compiled);
modTrace.traceability[0].status = 'STALE';
assert.throws(() => ingestCompiledContract(modTrace), /Traceability digest verification failed/);

// 4. Missing synthetic receipt identity bindings rejected
const sim = createOfflinePipelineDryRun(compiled);
assert.throws(() => sim.recordSyntheticReceipt({ gateId: 'g1', receiptId: 'r1', status: 'PASS' }), /simulationId mismatch or missing/);

// 5. New upstream PASS generation invalidates old downstream PASS
const b = { simulationId: sim.simulationId, contractHash: compiled.contractHash };
sim.recordSyntheticReceipt({ ...b, gateId: 'g1', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'echo 1' });
sim.recordSyntheticReceipt({ ...b, gateId: 'g2', receiptId: 'r2', status: 'PASS', tool: 'run_gate_check', command: 'echo 2', dependencyGenerations: { g1: 1 } });
assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_COMPLETE_SIMULATED');
sim.recordSyntheticReceipt({ ...b, gateId: 'g1', receiptId: 'r3', status: 'PASS', tool: 'run_command', command: 'echo 1' });
assert.equal(sim.assessDryRunCompletion().classification, 'DRY_RUN_INCOMPLETE_OR_FAILED');

console.log(JSON.stringify({ ok: true, p22ClosureChecksPassed: 5 }));
