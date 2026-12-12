import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createExperimentalRuntime } from './m3-experimental-runtime.mjs';
import { restoreSessionCheckpoint, saveSessionCheckpoint } from './m3_1-session-replay.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-m34-'));

// 1. Event continuity across checkpoint restoration
const rt = createExperimentalRuntime({ experimentId: 'exp-m34', sessionId: 'sess-m34', methodologyId: 'offline-replay', limits: { maxInvocations: 1 } });
await rt.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a portfolio website' }, actionId: 'act-1' });
const cpPath = path.join(tmpDir, 'm34-cp.json');
saveSessionCheckpoint(rt, cpPath);
const rest = restoreSessionCheckpoint(cpPath);
const restEvents = rest.runtime.exportObservabilityBundle().events.map((e) => e.eventType);
assert.ok(restEvents.includes('SESSION_INIT'));
assert.ok(restEvents.includes('VALIDATION_PASSED'));
assert.ok(restEvents.includes('CHECKPOINT_RESTORED'));

// 2. Budget-rejection observability without incrementing invocations
await assert.rejects(() => rest.runtime.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, actionId: 'act-2' }), /maxInvocations/);
const bAfterBudget = rest.runtime.exportObservabilityBundle();
assert.equal(bAfterBudget.accounting.invocations, 1);
assert.ok(bAfterBudget.events.some((e) => e.eventType === 'BUDGET_REJECTED'));

// 3. Defensive evidence export mutation isolation
bAfterBudget.events[0].details.mutated = true;
const bFresh = rest.runtime.exportObservabilityBundle();
assert.equal(bFresh.events[0].details.mutated, undefined);

// 4. Event origin & trust boundaries (caller cannot emit authoritative runtime event)
assert.throws(() => rest.runtime.annotateEvent('VALIDATION_PASSED', { actionId: 'fake' }), /authoritative runtime eventType/);
rest.runtime.annotateEvent('OPERATOR_NOTE', { note: 'reviewed' });
const noteEv = rest.runtime.exportObservabilityBundle().events.at(-1);
assert.equal(noteEv.observationType, 'CALLER_ANNOTATION');

// 5. Sensitive-information canary exclusion
const rtSec = createExperimentalRuntime({ experimentId: 'exp-sec', sessionId: 'sess-sec', methodologyId: 'offline-replay' });
await assert.rejects(
  () => rtSec.invokeIsolated({ method: 'proposeDecomposition', input: { rawIntent: 'Build a website' }, actionId: 'act-sec', behavior: 'throw_error', errorMessage: 'Auth failed for sk-testcanary123456' }),
  /Auth failed/
);
const secBundle = rtSec.exportObservabilityBundle();
assert.equal(JSON.stringify(secBundle).includes('sk-testcanary123456'), false);
assert.ok(secBundle.failedActions[0].error.includes('[REDACTED_KEY]'));

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, m34ChecksPassed: 5 }));
