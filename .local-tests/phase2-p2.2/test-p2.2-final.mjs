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
const compiled = compileIntentGraphToContract({
  taskId: 't-fin',
  projectDir: '.',
  scope: 's',
  graph,
  gateBindings: [
    { gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_command', command: 'echo 1', requiredArtifacts: ['dist/a.js'] },
    { gateId: 'g2', title: 'G2', mandatory: true, dependsOn: ['g1'], tool: 'run_gate_check', command: 'echo 2' },
  ],
});

const sim = createOfflinePipelineDryRun(compiled);
const b = { simulationId: sim.simulationId, contractHash: compiled.contractHash };

// 1. Missing command & missing requiredArtifacts rejected
assert.throws(() => sim.recordSyntheticReceipt({ ...b, gateId: 'g1', receiptId: 'r0', status: 'PASS', tool: 'run_command' }), /command binding mismatch or missing/);
assert.throws(() => sim.recordSyntheticReceipt({ ...b, gateId: 'g1', receiptId: 'r0b', status: 'PASS', tool: 'run_command', command: 'echo 1' }), /requiredArtifacts binding mismatch or missing/);

// 2. Obsolete upstream generation rejected
sim.recordSyntheticReceipt({ ...b, gateId: 'g1', receiptId: 'r1', status: 'PASS', tool: 'run_command', command: 'echo 1', requiredArtifacts: ['dist/a.js'] });
sim.recordSyntheticReceipt({ ...b, gateId: 'g1', receiptId: 'r2', status: 'PASS', tool: 'run_command', command: 'echo 1', requiredArtifacts: ['dist/a.js'] });
assert.throws(
  () => sim.recordSyntheticReceipt({ ...b, gateId: 'g2', receiptId: 'r3', status: 'PASS', tool: 'run_gate_check', command: 'echo 2', dependencyGenerations: { g1: 1 } }),
  /Obsolete or mismatched upstream generation/
);

// 3. Empty-string provenance rejected even with recalculated digests
const badProv = structuredClone(compiled);
badProv.traceability[0].provenance = [''];
const td = sha256Hex(JSON.stringify({ rawIntent: graph.rawIntent, domain: graph.domain, nodes: badProv.traceability }));
badProv.traceabilityDigest = td;
badProv.contractPayload.mandatoryRequirements = badProv.contractPayload.mandatoryRequirements.map((r) => r.startsWith('traceability-digest:') ? `traceability-digest: ${td}` : r);
badProv.contractHash = sha256Hex(JSON.stringify(badProv.contractPayload));
assert.throws(() => ingestCompiledContract(badProv), /Invalid or empty provenance/);

// 4. Non-array provenance ("" and false) rejected
for (const nonArr of ['', false]) {
  const np = structuredClone(compiled);
  np.traceability[0].provenance = nonArr;
  const td2 = sha256Hex(JSON.stringify({ rawIntent: graph.rawIntent, domain: graph.domain, nodes: np.traceability }));
  np.traceabilityDigest = td2;
  np.contractPayload.mandatoryRequirements = np.contractPayload.mandatoryRequirements.map((r) => r.startsWith('traceability-digest:') ? `traceability-digest: ${td2}` : r);
  np.contractHash = sha256Hex(JSON.stringify(np.contractPayload));
  assert.throws(() => ingestCompiledContract(np), /Invalid or empty provenance/);
}

console.log(JSON.stringify({ ok: true, p22FinalChecksPassed: 5 }));
