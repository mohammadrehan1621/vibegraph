import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createExperimentalRuntime } from './m3-experimental-runtime.mjs';
import { OfflineAdapterProvider, diffManifests, restoreSessionCheckpoint, saveSessionCheckpoint } from './m3_1-session-replay.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-m32-'));

// 1. Checkpointing during active invocation rejected
const rtActive = createExperimentalRuntime({ experimentId: 'exp-m32', sessionId: 'sess-m32-active', methodologyId: 'offline-replay', limits: { timeoutMs: 2000 } });
const pDelayed = rtActive.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, actionId: 'act-delayed', behavior: 'delayed_response', delayMs: 200 });
assert.throws(() => saveSessionCheckpoint(rtActive, path.join(tmpDir, 'active.json')), /Cannot save checkpoint while invocation is active/);
await pDelayed;

// 2. Stale / historical checkpoint generation rejected
const cp1 = path.join(tmpDir, 'cp-gen1.json');
const cp2 = path.join(tmpDir, 'cp-gen2.json');
saveSessionCheckpoint(rtActive, cp1);
await rtActive.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a SaaS website' }, actionId: 'act-2' });
saveSessionCheckpoint(rtActive, cp2);
assert.throws(() => restoreSessionCheckpoint(cp1), /Stale checkpoint generation/);
const r2 = restoreSessionCheckpoint(cp2);
assert.equal(r2.runtime.exportManifest().completedActions.length, 2);

// 3. completedActions difference detected in diffManifests
const mA = { experimentId: 'e', sessionId: 's', completedActions: ['a1'] };
const mB = { experimentId: 'e', sessionId: 's', completedActions: ['a1', 'a2'] };
assert.equal(diffManifests(mA, mB).identical, false);
assert.equal(diffManifests(mA, mB).metadataChanged, true);

// 4. Strict execution mode separation in OfflineAdapterProvider
const recorded = { providerId: 'off', methodologyId: 'm', nodes: [{ nodeId: 'custom-replay', status: 'OPEN', blocking: true }] };
const adapter = new OfflineAdapterProvider({ capabilities: ['synthetic', 'replay'], replayFixtures: { 'Build a site': recorded } });
const syn = await adapter.proposeDecomposition({ rawIntent: 'Build a site', requiredCapability: 'synthetic' });
assert.equal(syn.nodes[0].nodeId, 'req-objective');
const rep = await adapter.proposeDecomposition({ rawIntent: 'Build a site', requiredCapability: 'replay' });
assert.equal(rep.nodes[0].nodeId, 'custom-replay');
await assert.rejects(() => adapter.proposeDecomposition({ rawIntent: 'Missing', requiredCapability: 'replay' }), /Missing replay fixture/);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, m32ChecksPassed: 4 }));
