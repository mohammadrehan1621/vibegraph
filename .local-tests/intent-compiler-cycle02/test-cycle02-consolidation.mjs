import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EVENT_SCHEMA_VERSION, createExperimentalRuntime } from './m3-experimental-runtime.mjs';
import { diffManifests, restoreSessionCheckpoint, saveSessionCheckpoint } from './m3_1-session-replay.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-cons-'));

// 1. Checkpoint link semantics & imported event marking
const rt = createExperimentalRuntime({ experimentId: 'exp-c', sessionId: 'sess-c', methodologyId: 'offline-replay' });
await rt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a portfolio website' }, actionId: 'act-1' });
const cpPath = path.join(tmpDir, 'cons-cp.json');
const saved = saveSessionCheckpoint(rt, cpPath);
const rest = restoreSessionCheckpoint(cpPath);
const evs = rest.runtime.exportObservabilityBundle().events;
assert.equal(evs[0].imported, true);
const restEv = evs.at(-1);
assert.equal(restEv.eventType, 'CHECKPOINT_RESTORED');
assert.equal(restEv.details.restoredFromCheckpointHash, saved.checkpointHash);

// 2. Event-origin protection on recordCheckpointLifecycle
assert.throws(() => rest.runtime.recordCheckpointLifecycle('VALIDATION_PASSED', {}), /Unauthorized checkpoint lifecycle eventType/);

// 3. Recursive redaction in nested annotation properties
rest.runtime.annotateEvent('OPERATOR_NOTE', { nested: { note: 'Using Bearer tokensecret123' } });
const noteEv = rest.runtime.exportObservabilityBundle().events.at(-1);
assert.equal(JSON.stringify(noteEv).includes('tokensecret123'), false);
assert.ok(noteEv.details.nested.note.includes('Bearer [REDACTED_TOKEN]'));

// 4. Manifest comparison separates executionStateIdentical from evidenceHistoryChanged
const m1 = { experimentId: 'e', sessionId: 's', events: [{ seq: 1 }] };
const m2 = { experimentId: 'e', sessionId: 's', events: [{ seq: 1 }, { seq: 2 }] };
const d = diffManifests(m1, m2);
assert.equal(d.executionStateIdentical, true);
assert.equal(d.evidenceHistoryChanged, true);
assert.equal(d.identical, false);

// 5. Malformed initialEvents rejected
assert.throws(
  () => createExperimentalRuntime({ experimentId: 'e', sessionId: 's', methodologyId: 'm', initialEvents: [{ schemaVersion: EVENT_SCHEMA_VERSION, seq: 900, eventType: 'SESSION_INIT', experimentId: 'e', sessionId: 's' }] }),
  /Invalid imported event seq/
);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, consolidationChecksPassed: 5 }));
