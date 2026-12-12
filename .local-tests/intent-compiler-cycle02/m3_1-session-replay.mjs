import fs from 'node:fs';
import path from 'node:path';
import { DiscoveryProvider, assessReadiness, detectCycle, sha256Hex } from './cycle02-engine.mjs';
import { createExperimentalRuntime } from './m3-experimental-runtime.mjs';

export const CHECKPOINT_VERSION = '1.0.0';
const sessionGenerations = new Map();

export function saveSessionCheckpoint(runtime, filePath, { graph = null, pendingActions = [] } = {}) {
  if (!runtime || typeof runtime.exportManifest !== 'function') {
    throw new Error('Valid experimental runtime required');
  }
  const manifest = runtime.exportManifest();
  if (manifest.activeInvocation) {
    throw new Error(`Cannot save checkpoint while invocation is active (inFlightActionId: ${manifest.inFlightActionId ?? 'unknown'})`);
  }
  const nextGen = (sessionGenerations.get(manifest.sessionId) || 0) + 1;
  sessionGenerations.set(manifest.sessionId, nextGen);
  const payload = {
    checkpointVersion: CHECKPOINT_VERSION,
    checkpointGeneration: nextGen,
    experimentId: manifest.experimentId,
    sessionId: manifest.sessionId,
    methodologyId: manifest.methodologyId,
    modelIdentity: manifest.modelIdentity,
    executionMode: manifest.executionMode,
    budget: manifest.budget,
    accounting: manifest.accounting,
    completedActions: manifest.completedActions || [],
    transcript: manifest.transcript,
    events: manifest.events || [],
    graph,
    pendingActions: Array.isArray(pendingActions) ? pendingActions : [],
  };
  const checkpointHash = sha256Hex(JSON.stringify(payload));
  const full = { ...payload, checkpointHash };
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(full, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
  if (typeof runtime.recordCheckpointLifecycle === 'function') {
    runtime.recordCheckpointLifecycle('CHECKPOINT_SAVED', { checkpointGeneration: nextGen, checkpointHash });
  }
  return { filePath, checkpointHash, checkpointVersion: CHECKPOINT_VERSION, checkpointGeneration: nextGen };
}

export function restoreSessionCheckpoint(filePath, { expectedSessionId = null, expectedDigest = null, allowHistoricalRollback = false } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    throw new Error('Malformed or truncated checkpoint JSON');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid checkpoint object');
  if (parsed.checkpointVersion !== CHECKPOINT_VERSION) {
    throw new Error(`Unsupported checkpoint version: ${parsed.checkpointVersion}`);
  }
  const { checkpointHash, ...payload } = parsed;
  const actualHash = sha256Hex(JSON.stringify(payload));
  if (!checkpointHash || checkpointHash !== actualHash) {
    throw new Error('Checkpoint integrity check failed: hash mismatch');
  }
  if (expectedDigest && expectedDigest !== actualHash) {
    throw new Error('Checkpoint does not match expected trusted digest');
  }
  if (expectedSessionId && payload.sessionId !== expectedSessionId) {
    throw new Error(`Session identity mismatch: expected ${expectedSessionId}, got ${payload.sessionId}`);
  }
  const currentGen = sessionGenerations.get(payload.sessionId) || 0;
  const cpGen = typeof payload.checkpointGeneration === 'number' ? payload.checkpointGeneration : 0;
  if (!allowHistoricalRollback && cpGen < currentGen) {
    throw new Error(`Stale checkpoint generation: ${cpGen} < ${currentGen}`);
  }
  if (cpGen > currentGen) sessionGenerations.set(payload.sessionId, cpGen);
  if (!payload.accounting || typeof payload.accounting !== 'object' || typeof payload.accounting.invocations !== 'number' || payload.accounting.invocations < 0) {
    throw new Error('Invalid checkpoint accounting state');
  }
  if (!Array.isArray(payload.transcript)) {
    throw new Error('Invalid checkpoint transcript');
  }
  if (payload.graph) {
    if (!Array.isArray(payload.graph.nodes) || detectCycle(payload.graph.nodes)) {
      throw new Error('Corrupted or cyclic graph in checkpoint');
    }
    const ids = new Set();
    for (const n of payload.graph.nodes) {
      if (!n || typeof n.nodeId !== 'string' || !n.nodeId.trim()) throw new Error('Invalid node in checkpoint graph');
      if (ids.has(n.nodeId)) throw new Error(`Duplicate nodeId in checkpoint graph: ${n.nodeId}`);
      ids.add(n.nodeId);
    }
    for (const n of payload.graph.nodes) {
      for (const d of n.dependsOn || []) {
        if (!ids.has(d)) throw new Error(`Missing dependency '${d}' in checkpoint graph`);
      }
    }
  }
  if (payload.events !== undefined && !Array.isArray(payload.events)) {
    throw new Error('Invalid checkpoint events');
  }
  const runtime = createExperimentalRuntime({
    experimentId: payload.experimentId,
    sessionId: payload.sessionId,
    methodologyId: payload.methodologyId,
    modelIdentity: payload.modelIdentity,
    executionMode: payload.executionMode,
    limits: payload.budget,
    initialAccounting: payload.accounting,
    initialTranscript: payload.transcript,
    initialCompletedActions: payload.completedActions || [],
    initialEvents: payload.events || null,
  });
  runtime.recordCheckpointLifecycle(allowHistoricalRollback && cpGen < currentGen ? 'HISTORICAL_ROLLBACK' : 'CHECKPOINT_RESTORED', { restoredFromGeneration: cpGen, restoredFromCheckpointHash: actualHash });
  return {
    runtime,
    checkpointHash: actualHash,
    preservedAccounting: payload.accounting,
    preservedTranscript: payload.transcript,
    graph: payload.graph,
    pendingActions: payload.pendingActions || [],
  };
}

export function diffManifests(manifestA, manifestB) {
  const nodesA = new Map((manifestA.graph?.nodes || []).map((n) => [n.nodeId, n]));
  const nodesB = new Map((manifestB.graph?.nodes || []).map((n) => [n.nodeId, n]));
  const addedNodes = [...nodesB.keys()].filter((id) => !nodesA.has(id));
  const removedNodes = [...nodesA.keys()].filter((id) => !nodesB.has(id));
  const modifiedNodes = [...nodesB.keys()].filter((id) => nodesA.has(id) && JSON.stringify(nodesA.get(id)) !== JSON.stringify(nodesB.get(id)));
  const readinessA = manifestA.graph ? assessReadiness(manifestA.graph) : null;
  const readinessB = manifestB.graph ? assessReadiness(manifestB.graph) : null;
  const readinessChanged = JSON.stringify(readinessA?.classification) !== JSON.stringify(readinessB?.classification);
  const transcriptChanged = JSON.stringify(manifestA.transcript || []) !== JSON.stringify(manifestB.transcript || []);
  const accountingChanged = JSON.stringify(manifestA.accounting || {}) !== JSON.stringify(manifestB.accounting || {});
  const budgetChanged = JSON.stringify(manifestA.budget || {}) !== JSON.stringify(manifestB.budget || {});
  const metadataChanged =
    manifestA.experimentId !== manifestB.experimentId ||
    manifestA.sessionId !== manifestB.sessionId ||
    manifestA.methodologyId !== manifestB.methodologyId ||
    manifestA.executionMode !== manifestB.executionMode ||
    JSON.stringify(manifestA.modelIdentity || {}) !== JSON.stringify(manifestB.modelIdentity || {}) ||
    JSON.stringify(manifestA.completedActions || []) !== JSON.stringify(manifestB.completedActions || []) ||
    Boolean(manifestA.activeInvocation) !== Boolean(manifestB.activeInvocation) ||
    (manifestA.inFlightActionId ?? null) !== (manifestB.inFlightActionId ?? null) ||
    (manifestA.graph?.rawIntent ?? null) !== (manifestB.graph?.rawIntent ?? null) ||
    (manifestA.graph?.domain ?? null) !== (manifestB.graph?.domain ?? null) ||
    JSON.stringify(manifestA.pendingActions || []) !== JSON.stringify(manifestB.pendingActions || []);
  const evidenceHistoryChanged = JSON.stringify(manifestA.events || []) !== JSON.stringify(manifestB.events || []);
  const executionStateIdentical = !addedNodes.length && !removedNodes.length && !modifiedNodes.length && !readinessChanged && !transcriptChanged && !accountingChanged && !budgetChanged && !metadataChanged;
  return {
    addedNodes,
    removedNodes,
    modifiedNodes,
    readinessChanged,
    transcriptChanged,
    accountingChanged,
    budgetChanged,
    metadataChanged,
    evidenceHistoryChanged,
    executionStateIdentical,
    identical: executionStateIdentical && !evidenceHistoryChanged,
  };
}

export class OfflineAdapterProvider extends DiscoveryProvider {
  constructor({ providerId = 'offline-adapter-v1', methodologyId = 'offline-replay', capabilities = ['synthetic', 'replay'], replayFixtures = {} } = {}) {
    super(providerId, methodologyId);
    this.capabilities = capabilities;
    this.replayFixtures = replayFixtures;
  }
  supportsCapability(cap) {
    return this.capabilities.includes(cap);
  }
  async proposeDecomposition({ rawIntent, requiredCapability = 'synthetic' }) {
    if (!this.supportsCapability(requiredCapability)) {
      throw new Error(`Unsupported provider capability: ${requiredCapability}`);
    }
    if (requiredCapability === 'replay') {
      if (!Object.prototype.hasOwnProperty.call(this.replayFixtures, rawIntent)) {
        throw new Error(`Missing replay fixture for intent: ${rawIntent}`);
      }
      return this.replayFixtures[rawIntent];
    }
    return {
      providerId: this.providerId,
      methodologyId: this.methodologyId,
      nodes: [
        { nodeId: 'req-objective', type: 'OBJECTIVE', value: rawIntent, status: 'INFERRED', blocking: true, dependsOn: [], uncertainty: { level: 'LOW', reason: 'Synthetic fixture' } },
      ],
    };
  }
}
