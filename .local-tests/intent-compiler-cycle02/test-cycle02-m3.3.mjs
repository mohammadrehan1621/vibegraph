import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createExperimentalRuntime } from './m3-experimental-runtime.mjs';
import { diffManifests, restoreSessionCheckpoint, saveSessionCheckpoint } from './m3_1-session-replay.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-m33-'));

// 1. Successful invocation event chronology & observationType separation
const rt = createExperimentalRuntime({ experimentId: 'exp-m33', sessionId: 'sess-m33', methodologyId: 'offline-replay', limits: { timeoutMs: 2000 } });
await rt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a portfolio website' }, caseId: 'case-1', actionId: 'act-1' });
const b1 = rt.exportObservabilityBundle();
assert.deepEqual(b1.events.map((e) => e.eventType), ['SESSION_INIT', 'INVOCATION_START', 'PROVIDER_RESPONSE', 'VALIDATION_PASSED']);
assert.equal(b1.events[2].observationType, 'PROVIDER_CLAIM');
assert.equal(b1.events[3].observationType, 'OBSERVED_FACT');
assert.equal(b1.bundleHash.length, 64);

// 2. Failed invocation preserves actionId in transcript and events
await assert.rejects(
  () => rt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, caseId: 'case-2', actionId: 'act-fail', behavior: 'throw_error', errorMessage: 'boom' }),
  /boom/
);
const m = rt.exportManifest();
const errEntry = m.transcript.find((t) => t.outcome === 'ERROR');
assert.equal(errEntry.actionId, 'act-fail');
const b2 = rt.exportObservabilityBundle();
assert.equal(b2.failedActions[0].actionId, 'act-fail');

// 3. Checkpoint & restore events
const cpPath = path.join(tmpDir, 'm33-cp.json');
saveSessionCheckpoint(rt, cpPath);
const rest = restoreSessionCheckpoint(cpPath);
const bRest = rest.runtime.exportObservabilityBundle();
assert.ok(bRest.events.some((e) => e.eventType === 'CHECKPOINT_RESTORED'));

// 4. diffManifests detects activeInvocation and inFlightActionId
assert.equal(diffManifests({ activeInvocation: false, inFlightActionId: null }, { activeInvocation: true, inFlightActionId: 'act-9' }).identical, false);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, m33ObservabilityChecksPassed: 4 }));
