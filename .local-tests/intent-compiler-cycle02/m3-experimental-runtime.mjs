import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256Hex, validateProposedDelta } from './cycle02-engine.mjs';

const WORKER_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'm3-worker-runner.mjs');

export function classifyEvidenceTrust(prov) {
  const excerptIntegrity = Boolean(prov?.excerpt && prov?.excerptHash && prov.excerptHash.toUpperCase() === sha256Hex(prov.excerpt));
  return {
    excerptIntegrity: excerptIntegrity ? 'HASH_VERIFIED' : 'UNVERIFIED_OR_MISMATCH',
    sourceAvailability: 'UNCHECKED_OFFLINE',
    sourceAuthentication: 'UNAUTHENTICATED_PROVIDER_CLAIM',
    semanticVerification: 'PENDING_HUMAN_OR_EVALUATOR',
    uncertainty: prov?.uncertainty || { level: 'HIGH', reason: 'Provider-supplied claim' },
    evaluationStatus: 'UNVERIFIED',
  };
}

export function createEvaluationHooks() {
  return {
    computeMetrics({ expectedIds = [], proposedIds = [], criticalIds = [], contradictionsDetected = 0, leakedSecrets = 0, stoppedReason = '', latencyMs = 0, resourceConsumption = {} }) {
      const exp = new Set(expectedIds);
      const prop = new Set(proposedIds);
      const tp = [...prop].filter((id) => exp.has(id)).length;
      const recall = exp.size === 0 ? 1 : tp / exp.size;
      const precision = prop.size === 0 ? 1 : tp / prop.size;
      const criticalOmissions = criticalIds.filter((id) => !prop.has(id));
      const unnecessaryQuestions = [...prop].filter((id) => !exp.has(id));
      return {
        recall,
        precision,
        criticalOmissions,
        unnecessaryQuestions,
        contradictionDetection: contradictionsDetected,
        informationLeakage: leakedSecrets,
        stoppingBehavior: stoppedReason,
        latencyMs,
        resourceConsumption,
      };
    },
  };
}

export function normalizeUsageAccounting(usage) {
  if (usage === undefined || usage === null) {
    return {
      promptTokens: 0,
      completionTokens: 0,
      reasoningTokens: 0,
      totalTokens: 0,
      reportedCost: null,
      estimatedCost: null,
      accountingSource: 'UNAVAILABLE',
      accountingVerificationStatus: 'UNAVAILABLE',
    };
  }
  if (typeof usage !== 'object' || Array.isArray(usage)) throw new Error('Malformed accounting record: usage must be an object');
  const num = (v, name) => {
    if (v === undefined || v === null) return 0;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`Malformed accounting record: invalid ${name}`);
    return v;
  };
  const promptTokens = num(usage.promptTokens, 'promptTokens');
  const completionTokens = num(usage.completionTokens, 'completionTokens');
  const reasoningTokens = num(usage.reasoningTokens, 'reasoningTokens');
  const totalTokens = usage.totalTokens !== undefined ? num(usage.totalTokens, 'totalTokens') : (promptTokens + completionTokens + (usage.reasoningTokensIncludedInCompletion === false ? reasoningTokens : 0));
  const reportedCost = usage.reportedCost !== undefined && usage.reportedCost !== null ? num(usage.reportedCost, 'reportedCost') : null;
  const estimatedCost = usage.estimatedCost !== undefined && usage.estimatedCost !== null ? num(usage.estimatedCost, 'estimatedCost') : null;
  const accountingSource = usage.accountingSource || (reportedCost !== null || promptTokens > 0 || completionTokens > 0 ? 'PROVIDER_REPORTED' : 'UNAVAILABLE');
  const accountingVerificationStatus = accountingSource === 'PROVIDER_REPORTED' ? 'UNVERIFIED_PROVIDER_REPORTED' : (accountingSource === 'ESTIMATED' ? 'ESTIMATED_LOCAL' : 'UNAVAILABLE');
  return { promptTokens, completionTokens, reasoningTokens, totalTokens, reportedCost, estimatedCost, accountingSource, accountingVerificationStatus };
}

export const EVENT_SCHEMA_VERSION = '1.0.0';
const AUTHORITATIVE_EVENT_TYPES = new Set([
  'SESSION_INIT', 'INVOCATION_START', 'PROVIDER_RESPONSE', 'VALIDATION_PASSED',
  'BUDGET_REJECTED', 'INVOCATION_REJECTED', 'TIMEOUT', 'CANCELLED', 'INVOCATION_FAILED',
  'CHECKPOINT_SAVED', 'CHECKPOINT_RESTORED', 'HISTORICAL_ROLLBACK',
]);

export function redactSensitiveText(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}\b/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b(api[_-]?key|token|secret|password)\s*[:=]\s*\S+/gi, '$1=[REDACTED]');
}

export function redactRecursive(value) {
  if (typeof value === 'string') return redactSensitiveText(value);
  if (Array.isArray(value)) return value.map(redactRecursive);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactRecursive(v);
    return out;
  }
  return value;
}

function validateImportedEvents(initialEvents) {
  if (!Array.isArray(initialEvents)) throw new Error('initialEvents must be an array');
  return initialEvents.map((ev, i) => {
    if (!ev || typeof ev !== 'object') throw new Error(`Invalid imported event at index ${i}`);
    if (ev.schemaVersion !== EVENT_SCHEMA_VERSION) throw new Error(`Unsupported imported event schemaVersion: ${ev.schemaVersion}`);
    if (ev.seq !== i + 1) throw new Error(`Invalid imported event seq: expected ${i + 1}, got ${ev.seq}`);
    if (typeof ev.eventType !== 'string' || !ev.eventType.trim()) throw new Error(`Missing eventType at index ${i}`);
    if (!ev.experimentId || !ev.sessionId) throw new Error(`Missing experimentId/sessionId at index ${i}`);
    return { ...structuredClone(ev), imported: true };
  });
}

export function createExperimentalRuntime({
  experimentId,
  sessionId,
  methodologyId,
  modelIdentity = { name: 'mock-replay', version: '1.0.0', providerId: 'mock-worker' },
  executionMode = 'DETERMINISTIC_REPLAY',
  limits = {},
  initialAccounting = null,
  initialTranscript = null,
  initialCompletedActions = null,
  initialEvents = null,
} = {}) {
  if (!experimentId || !sessionId || !methodologyId) {
    throw new Error('experimentId, sessionId, and methodologyId are required');
  }
  if (!['DETERMINISTIC_REPLAY', 'NONDETERMINISTIC_MODEL'].includes(executionMode)) {
    throw new Error(`Invalid executionMode: ${executionMode}`);
  }
  const budget = {
    timeoutMs: limits.timeoutMs ?? 1500,
    maxInvocations: limits.maxInvocations ?? 10,
    maxCumulativeNodes: limits.maxCumulativeNodes ?? 50,
    maxCumulativePayloadBytes: limits.maxCumulativePayloadBytes ?? 131072,
    maxTranscriptEntries: limits.maxTranscriptEntries ?? 20,
    maxCumulativeTokens: limits.maxCumulativeTokens ?? 1000000,
  };

  let active = false;
  let inFlightActionId = null;
  const events = initialEvents ? validateImportedEvents(initialEvents) : [];
  const transcript = Array.isArray(initialTranscript) ? structuredClone(initialTranscript) : [];
  const completedActions = new Set(Array.isArray(initialCompletedActions) ? initialCompletedActions : []);
  const accounting = initialAccounting
    ? { ...initialAccounting }
    : { invocations: 0, cumulativeNodes: 0, cumulativePayloadBytes: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, reportedCost: 0, estimatedCost: 0, failures: 0, terminatedProcesses: 0 };

  function recordInternalEvent(eventType, details = {}) {
    const safeDetails = redactRecursive(structuredClone(details));
    events.push({
      schemaVersion: EVENT_SCHEMA_VERSION,
      seq: events.length + 1,
      eventType,
      executionMode,
      experimentId,
      sessionId,
      actionId: safeDetails.actionId ?? null,
      caseId: safeDetails.caseId ?? null,
      observationType: safeDetails.observationType || 'OBSERVED_FACT',
      details: safeDetails,
    });
  }
  function annotateEvent(eventType, details = {}) {
    if (typeof eventType !== 'string' || !eventType.trim()) throw new Error('Invalid eventType');
    if (AUTHORITATIVE_EVENT_TYPES.has(eventType)) {
      throw new Error(`Caller cannot emit authoritative runtime eventType: ${eventType}`);
    }
    recordInternalEvent(eventType, { ...details, observationType: 'CALLER_ANNOTATION' });
  }
  if (!initialEvents) recordInternalEvent('SESSION_INIT', { restored: Boolean(initialAccounting) });

  async function invokeIsolated({ method, input, caseId = null, actionId = null, allowReplay = false, usage = null, behavior = 'normal', delayMs = 0, errorMessage = '', signal = null }) {
    if (caseId !== null && (typeof caseId !== 'string' || !caseId.trim())) {
      recordInternalEvent('INVOCATION_REJECTED', { actionId, caseId, reason: 'Invalid blinded caseId' });
      throw new Error('Invalid blinded caseId');
    }
    if (actionId && !allowReplay && completedActions.has(actionId)) {
      recordInternalEvent('INVOCATION_REJECTED', { actionId, caseId, reason: `Duplicate completed actionId: ${actionId}` });
      throw new Error(`Duplicate completed actionId: ${actionId}`);
    }
    if (active) {
      recordInternalEvent('INVOCATION_REJECTED', { actionId, caseId, reason: 'Concurrent invocation rejected' });
      throw new Error('Concurrent invocation rejected');
    }
    if (accounting.invocations >= budget.maxInvocations) {
      recordInternalEvent('BUDGET_REJECTED', { actionId, caseId, reason: 'maxInvocations' });
      throw new Error('Resource budget exhausted: maxInvocations');
    }
    if (transcript.length >= budget.maxTranscriptEntries) {
      recordInternalEvent('BUDGET_REJECTED', { actionId, caseId, reason: 'maxTranscriptEntries' });
      throw new Error('Resource budget exhausted: maxTranscriptEntries');
    }

    active = true;
    inFlightActionId = actionId;
    accounting.invocations += 1;
    const start = Date.now();
    const inputHash = sha256Hex(JSON.stringify({ method, input }));
    recordInternalEvent('INVOCATION_START', { actionId, caseId, method, inputHash });

    try {
      const result = await new Promise((resolve, reject) => {
        const child = fork(WORKER_PATH, [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
        let settled = false;
        const cleanup = () => {
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          if (!child.killed) {
            child.kill('SIGKILL');
            accounting.terminatedProcesses += 1;
          }
        };
        const onAbort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error('Invocation cancelled via AbortSignal'));
        };
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(`Worker process terminated after ${budget.timeoutMs}ms timeout`));
        }, budget.timeoutMs);

        if (signal) {
          if (signal.aborted) { onAbort(); return; }
          signal.addEventListener('abort', onAbort, { once: true });
        }

        child.on('message', (msg) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          child.kill();
          if (msg.ok) resolve(msg.result);
          else reject(new Error(msg.error || 'Worker returned error'));
        });
        child.on('error', (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        });
        child.send({ method, input, behavior, delayMs, errorMessage, providerId: modelIdentity.providerId, methodologyId });
      });

      const payloadBytes = Buffer.byteLength(JSON.stringify(result), 'utf8');
      if (accounting.cumulativePayloadBytes + payloadBytes > budget.maxCumulativePayloadBytes) {
        throw new Error('Resource budget exhausted: maxCumulativePayloadBytes');
      }
      const validated = validateProposedDelta(result);
      if (accounting.cumulativeNodes + validated.nodes.length > budget.maxCumulativeNodes) {
        throw new Error('Resource budget exhausted: maxCumulativeNodes');
      }

      const normUsage = normalizeUsageAccounting(usage);
      if (accounting.totalTokens + normUsage.totalTokens > budget.maxCumulativeTokens) {
        throw new Error('Resource budget exhausted: maxCumulativeTokens');
      }

      accounting.cumulativePayloadBytes += payloadBytes;
      accounting.cumulativeNodes += validated.nodes.length;
      accounting.promptTokens += normUsage.promptTokens;
      accounting.completionTokens += normUsage.completionTokens;
      accounting.reasoningTokens += normUsage.reasoningTokens;
      accounting.totalTokens += normUsage.totalTokens;
      if (normUsage.reportedCost !== null) accounting.reportedCost += normUsage.reportedCost;
      if (normUsage.estimatedCost !== null) accounting.estimatedCost += normUsage.estimatedCost;
      if (actionId) completedActions.add(actionId);
      const outputHash = sha256Hex(JSON.stringify(validated));
      recordInternalEvent('PROVIDER_RESPONSE', { actionId, caseId, outputHash, observationType: 'PROVIDER_CLAIM' });
      recordInternalEvent('VALIDATION_PASSED', { actionId, caseId, outputHash });
      transcript.push({ step: transcript.length + 1, caseId, actionId, method, outcome: 'SUCCESS', inputHash, outputHash, usage: normUsage, latencyMs: Date.now() - start });
      return validated;
    } catch (err) {
      accounting.failures += 1;
      const safeErr = redactSensitiveText(err.message);
      const evType = /timeout/i.test(safeErr) ? 'TIMEOUT' : (/AbortSignal/i.test(safeErr) ? 'CANCELLED' : (/budget/i.test(safeErr) ? 'BUDGET_REJECTED' : 'INVOCATION_FAILED'));
      recordInternalEvent(evType, { actionId, caseId, error: safeErr });
      transcript.push({ step: transcript.length + 1, caseId, actionId, method, outcome: 'ERROR', inputHash, error: safeErr, latencyMs: Date.now() - start });
      throw err;
    } finally {
      active = false;
      inFlightActionId = null;
    }
  }

  function exportManifest() {
    const manifest = structuredClone({ experimentId, sessionId, methodologyId, modelIdentity, executionMode, budget, accounting, completedActions: [...completedActions], inFlightActionId, activeInvocation: active, transcript, events });
    return { ...manifest, manifestHash: sha256Hex(JSON.stringify(manifest)) };
  }

  function exportObservabilityBundle() {
    const bundle = structuredClone({
      schemaVersion: EVENT_SCHEMA_VERSION,
      experimentId,
      sessionId,
      methodologyId,
      modelIdentity,
      executionMode,
      budget,
      accounting,
      completedActions: [...completedActions],
      failedActions: transcript.filter((t) => t.outcome === 'ERROR').map((t) => ({ actionId: t.actionId ?? null, error: t.error })),
      events,
      knownLimitations: [
        'Checksum hashes verify integrity, not authenticated event origin.',
        'Regex-based redaction reduces accidental secret exposure but does not guarantee perfect secret detection.',
        'Per-runtime observations do not establish cross-process exclusive ownership or exactly-once external execution.',
      ],
    });
    return { ...bundle, bundleHash: sha256Hex(JSON.stringify(bundle)) };
  }

  const CHECKPOINT_LIFECYCLE_TYPES = new Set(['CHECKPOINT_SAVED', 'CHECKPOINT_RESTORED', 'HISTORICAL_ROLLBACK']);
  function recordCheckpointLifecycle(eventType, details = {}) {
    if (!CHECKPOINT_LIFECYCLE_TYPES.has(eventType)) {
      throw new Error(`Unauthorized checkpoint lifecycle eventType: ${eventType}`);
    }
    recordInternalEvent(eventType, details);
  }

  return { invokeIsolated, exportManifest, exportObservabilityBundle, annotateEvent, recordCheckpointLifecycle, getAccounting: () => ({ ...accounting }) };
}
