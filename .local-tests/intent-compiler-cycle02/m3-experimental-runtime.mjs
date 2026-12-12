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
  const events = [];
  const transcript = Array.isArray(initialTranscript) ? [...initialTranscript] : [];
  const completedActions = new Set(Array.isArray(initialCompletedActions) ? initialCompletedActions : []);
  const accounting = initialAccounting
    ? { ...initialAccounting }
    : { invocations: 0, cumulativeNodes: 0, cumulativePayloadBytes: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0, totalTokens: 0, reportedCost: 0, estimatedCost: 0, failures: 0, terminatedProcesses: 0 };

  function recordEvent(eventType, details = {}) {
    events.push({
      schemaVersion: EVENT_SCHEMA_VERSION,
      seq: events.length + 1,
      eventType,
      executionMode,
      experimentId,
      sessionId,
      actionId: details.actionId ?? null,
      caseId: details.caseId ?? null,
      observationType: details.observationType || 'OBSERVED_FACT',
      details,
    });
  }
  recordEvent('SESSION_INIT', { restored: Boolean(initialAccounting) });

  async function invokeIsolated({ method, input, caseId = null, actionId = null, allowReplay = false, usage = null, behavior = 'normal', delayMs = 0, errorMessage = '', signal = null }) {
    if (caseId !== null && (typeof caseId !== 'string' || !caseId.trim())) throw new Error('Invalid blinded caseId');
    if (actionId && !allowReplay && completedActions.has(actionId)) {
      throw new Error(`Duplicate completed actionId: ${actionId}`);
    }
    if (active) throw new Error('Concurrent invocation rejected');
    if (accounting.invocations >= budget.maxInvocations) throw new Error('Resource budget exhausted: maxInvocations');
    if (transcript.length >= budget.maxTranscriptEntries) throw new Error('Resource budget exhausted: maxTranscriptEntries');

    active = true;
    inFlightActionId = actionId;
    accounting.invocations += 1;
    const start = Date.now();
    const inputHash = sha256Hex(JSON.stringify({ method, input }));
    recordEvent('INVOCATION_START', { actionId, caseId, method, inputHash });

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
      recordEvent('PROVIDER_RESPONSE', { actionId, caseId, outputHash, observationType: 'PROVIDER_CLAIM' });
      recordEvent('VALIDATION_PASSED', { actionId, caseId, outputHash });
      transcript.push({ step: transcript.length + 1, caseId, actionId, method, outcome: 'SUCCESS', inputHash, outputHash, usage: normUsage, latencyMs: Date.now() - start });
      return validated;
    } catch (err) {
      accounting.failures += 1;
      const evType = /timeout/i.test(err.message) ? 'TIMEOUT' : (/AbortSignal/i.test(err.message) ? 'CANCELLED' : (/budget/i.test(err.message) ? 'BUDGET_REJECTED' : 'INVOCATION_FAILED'));
      recordEvent(evType, { actionId, caseId, error: err.message });
      transcript.push({ step: transcript.length + 1, caseId, actionId, method, outcome: 'ERROR', inputHash, error: err.message, latencyMs: Date.now() - start });
      throw err;
    } finally {
      active = false;
      inFlightActionId = null;
    }
  }

  function exportManifest() {
    const manifest = { experimentId, sessionId, methodologyId, modelIdentity, executionMode, budget, accounting: { ...accounting }, completedActions: [...completedActions], inFlightActionId, activeInvocation: active, transcript: [...transcript] };
    return { ...manifest, manifestHash: sha256Hex(JSON.stringify(manifest)) };
  }

  function exportObservabilityBundle() {
    const bundle = {
      schemaVersion: EVENT_SCHEMA_VERSION,
      experimentId,
      sessionId,
      methodologyId,
      modelIdentity,
      executionMode,
      budget,
      accounting: { ...accounting },
      completedActions: [...completedActions],
      failedActions: transcript.filter((t) => t.outcome === 'ERROR').map((t) => ({ actionId: t.actionId ?? null, error: t.error })),
      events: [...events],
      knownLimitations: [
        'Checksum hashes verify integrity, not authenticated event origin.',
        'Per-runtime observations do not establish cross-process exclusive ownership or exactly-once external execution.',
      ],
    };
    return { ...bundle, bundleHash: sha256Hex(JSON.stringify(bundle)) };
  }

  return { invokeIsolated, exportManifest, exportObservabilityBundle, recordEvent, getAccounting: () => ({ ...accounting }) };
}
