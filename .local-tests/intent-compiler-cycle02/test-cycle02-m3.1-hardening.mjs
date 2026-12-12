import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createExperimentalRuntime } from './m3-experimental-runtime.mjs';
import { OfflineAdapterProvider, diffManifests, restoreSessionCheckpoint, saveSessionCheckpoint } from './m3_1-session-replay.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-m31h-'));
const cpPath = path.join(tmpDir, 'hardened-cp.json');

// 1. Operational state restoration (exhausted budget remains exhausted after restore)
const rt = createExperimentalRuntime({
  experimentId: 'exp-h1',
  sessionId: 'sess-h1',
  methodologyId: 'offline-replay',
  limits: { maxInvocations: 1, maxCumulativeTokens: 60 },
});
await rt.invokeIsolated({
  method: 'proposeDecomposition',
  input: { rawIntent: 'Build a portfolio website' },
  actionId: 'act-1',
  usage: { promptTokens: 40, completionTokens: 20 },
});
await assert.rejects(() => rt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' } }), /maxInvocations/);

const saved = saveSessionCheckpoint(rt, cpPath);
const restored = restoreSessionCheckpoint(cpPath, { expectedDigest: saved.checkpointHash });
const restoredManifest = restored.runtime.exportManifest();
assert.equal(restoredManifest.accounting.invocations, 1);
assert.equal(restoredManifest.accounting.totalTokens, 60);
assert.equal(restoredManifest.transcript.length, 1);
await assert.rejects(() => restored.runtime.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' } }), /maxInvocations/);

// 2. Completed action protection across restore
const rtAct = createExperimentalRuntime({ experimentId: 'exp-act', sessionId: 'sess-act', methodologyId: 'offline-replay', limits: { maxInvocations: 5 } });
await rtAct.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, actionId: 'act-unique-1' });
const cpAct = path.join(tmpDir, 'act-cp.json');
saveSessionCheckpoint(rtAct, cpAct);
const restAct = restoreSessionCheckpoint(cpAct);
await assert.rejects(
  () => restAct.runtime.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, actionId: 'act-unique-1' }),
  /Duplicate completed actionId/
);

// 3. Checkpoint validation rejects duplicate nodeId & missing dependency at restore time
const dupGraph = { nodes: [{ nodeId: 'a', dependsOn: [] }, { nodeId: 'a', dependsOn: [] }] };
const dupCp = path.join(tmpDir, 'dup-cp.json');
saveSessionCheckpoint(rtAct, dupCp, { graph: dupGraph });
assert.throws(() => restoreSessionCheckpoint(dupCp), /Duplicate nodeId/);

const missingDepGraph = { nodes: [{ nodeId: 'a', dependsOn: ['nonexistent'] }] };
const missCp = path.join(tmpDir, 'miss-cp.json');
saveSessionCheckpoint(rtAct, missCp, { graph: missingDepGraph });
assert.throws(() => restoreSessionCheckpoint(missCp), /Missing dependency/);

// 4. Manifest diff detects maxInvocations & graph.rawIntent changes
const m1 = { experimentId: 'e1', sessionId: 's1', budget: { maxInvocations: 1 }, graph: { rawIntent: 'A', nodes: [] } };
const m2 = { experimentId: 'e1', sessionId: 's1', budget: { maxInvocations: 2 }, graph: { rawIntent: 'A', nodes: [] } };
const m3 = { experimentId: 'e1', sessionId: 's1', budget: { maxInvocations: 1 }, graph: { rawIntent: 'B', nodes: [] } };
assert.equal(diffManifests(m1, m2).identical, false);
assert.equal(diffManifests(m1, m2).budgetChanged, true);
assert.equal(diffManifests(m1, m3).identical, false);
assert.equal(diffManifests(m1, m3).metadataChanged, true);

// 5. OfflineAdapterProvider rejects missing replay fixture explicitly
const replayAdapter = new OfflineAdapterProvider({ capabilities: ['synthetic', 'replay'], replayFixtures: {} });
await assert.rejects(
  () => replayAdapter.proposeDecomposition({ rawIntent: 'Unrecorded intent', requiredCapability: 'replay' }),
  /Missing replay fixture/
);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, m31HardeningChecksPassed: 5 }));
