import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assessReadiness, confirmNode, createGraph } from './cycle02-engine.mjs';
import { createExperimentalRuntime } from './m3-experimental-runtime.mjs';
import { OfflineAdapterProvider, diffManifests, restoreSessionCheckpoint, saveSessionCheckpoint } from './m3_1-session-replay.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-m31-'));
const cpPath = path.join(tmpDir, 'session-cp.json');

// 1. Valid checkpoint save & restore with budget preservation
const rt = createExperimentalRuntime({ experimentId: 'exp-m31', sessionId: 'sess-m31', methodologyId: 'offline-replay', limits: { maxInvocations: 5 } });
const delta = await rt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a portfolio website' }, caseId: 'case-01', usage: { promptTokens: 40, completionTokens: 20 } });
const graph = createGraph('Build a portfolio website', delta);
const saved = saveSessionCheckpoint(rt, cpPath, { graph, pendingActions: ['confirm:q-site-type'] });
assert.equal(saved.checkpointVersion, '1.0.0');

const restored = restoreSessionCheckpoint(cpPath, { expectedSessionId: 'sess-m31', expectedDigest: saved.checkpointHash });
assert.equal(restored.preservedAccounting.invocations, 1);
assert.equal(restored.preservedAccounting.totalTokens, 60);
assert.equal(restored.preservedTranscript.length, 1);

// 2. Corrupted checkpoint & trusted digest mismatch rejected
const rawCp = JSON.parse(fs.readFileSync(cpPath, 'utf8'));
rawCp.accounting.invocations = 0; // tamper
const badHashPath = path.join(tmpDir, 'bad-hash.json');
fs.writeFileSync(badHashPath, JSON.stringify(rawCp), 'utf8');
assert.throws(() => restoreSessionCheckpoint(badHashPath), /hash mismatch/);

// 3. Truncated / malformed JSON rejected
const truncPath = path.join(tmpDir, 'trunc.json');
fs.writeFileSync(truncPath, '{"checkpointVersion":', 'utf8');
assert.throws(() => restoreSessionCheckpoint(truncPath), /Malformed or truncated/);

// 4. Unsupported checkpoint version rejected
const verPath = path.join(tmpDir, 'bad-ver.json');
fs.writeFileSync(verPath, JSON.stringify({ ...rawCp, checkpointVersion: '9.9.9' }), 'utf8');
assert.throws(() => restoreSessionCheckpoint(verPath), /Unsupported checkpoint version/);

// 5. Session identity mismatch rejected
assert.throws(() => restoreSessionCheckpoint(cpPath, { expectedSessionId: 'wrong-sess' }), /Session identity mismatch/);

// 6. Manifest diff: identical replay vs modified graph
const mA = { ...rt.exportManifest(), graph };
assert.equal(diffManifests(mA, mA).identical, true);
const graph2 = structuredClone(graph);
confirmNode(graph2, 'req-objective', 'Build a portfolio website');
confirmNode(graph2, 'q-site-type', 'portfolio');
const mB = { ...rt.exportManifest(), graph: graph2 };
const diff = diffManifests(mA, mB);
assert.equal(diff.identical, false);
assert.equal(diff.readinessChanged, true);
assert.ok(diff.modifiedNodes.includes('q-site-type'));

// 7. OfflineAdapterProvider capability check
const adapter = new OfflineAdapterProvider({ capabilities: ['synthetic'] });
assert.equal(adapter.supportsCapability('synthetic'), true);
await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Build a website', requiredCapability: 'live-gpu' }), /Unsupported provider capability/);

// 8. Dependency-aware recovery (defer unresolved dep, continue independent work, restore & reintegrate)
const depGraph = createGraph('Build an agency website', {
  nodes: [
    { nodeId: 'req-objective', type: 'OBJECTIVE', value: 'Build an agency website', status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-brand', type: 'QUESTION', value: null, status: 'OPEN', blocking: false, dependsOn: [], uncertainty: { level: 'LOW' } },
    { nodeId: 'q-site-type', type: 'QUESTION', value: null, status: 'OPEN', blocking: true, dependsOn: ['req-objective'], uncertainty: { level: 'MEDIUM' } },
  ],
});
confirmNode(depGraph, 'req-objective', 'Build an agency website');
saveSessionCheckpoint(rt, cpPath, { graph: depGraph, pendingActions: ['defer:q-site-type'] });
const rec = restoreSessionCheckpoint(cpPath);
confirmNode(rec.graph, 'q-brand', 'Minimalist');
assert.equal(assessReadiness(rec.graph).engineeringReady, false);
confirmNode(rec.graph, 'q-site-type', 'business');
assert.equal(assessReadiness(rec.graph).engineeringReady, true);
assert.equal(rec.graph.nodes.find((n) => n.nodeId === 'q-brand').status, 'CONFIRMED');

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, m31ChecksPassed: 8, dependencyRecoveryVerified: true }));
