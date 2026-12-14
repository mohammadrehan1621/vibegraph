import crypto from 'node:crypto';
import {
  detectCycle,
  isUnsupportedDomain,
  sha256Hex,
  validateProposedDelta,
  validateProvenance,
} from '../intent-compiler-cycle02/cycle02-engine.mjs';
import { compileIntentGraphToContract } from '../phase2-p2.1/p2_1-contract-bridge.mjs';
import { createOfflinePipelineDryRun } from '../phase2-p2.2/p2_2-offline-pipeline.mjs';
import { createDefaultContradictionRegistry } from './p2_4-contradiction-engine.mjs';

export const P24_NODE_STATUSES = ['OPEN', 'INFERRED', 'RECOMMENDED', 'CONFIRMED', 'REJECTED', 'STALE', 'WITHDRAWN'];
export const CONFIRMATION_MODES = ['SCRIPTED_DEMO', 'OPERATOR_RECORDED'];

function clone(v) {
  return structuredClone(v);
}

function hashGraphState(graph, revision) {
  const canonicalNodes = [...graph.nodes]
    .sort((a, b) => a.nodeId.localeCompare(b.nodeId))
    .map((n) => ({
      nodeId: n.nodeId,
      type: n.type ?? null,
      value: n.value ?? null,
      status: n.status,
      blocking: Boolean(n.blocking),
      essential: Boolean(n.essential),
      dependsOn: [...(n.dependsOn || [])].sort(),
      uncertainty: n.uncertainty || null,
      lastModifiedRevision: n.lastModifiedRevision ?? 0,
      confirmedAtRevision: n.confirmedAtRevision ?? null,
      confirmationMode: n.confirmationMode ?? null,
      withdrawnReason: n.withdrawnReason ?? null,
    }));
  return sha256Hex(JSON.stringify({
    revision,
    rawIntent: graph.rawIntent,
    domain: graph.domain,
    compiledStale: graph.compiledStale,
    nodes: canonicalNodes,
  }));
}

function recordTurnAndRevision(session, { actorType, actorId, action, targetNodeIds = [], provenance = [], inputPayload = null, recalibrationTrace = null, notes = null }) {
  session.currentRevision += 1;
  const rev = session.currentRevision;
  const turnIndex = session.turns.length + 1;
  const contradictionReport = session.contradictionRegistry.evaluate(session.graph);
  const revisionHash = hashGraphState(session.graph, rev);

  const turnRecord = {
    turnIndex,
    revision: rev,
    actorType,
    actorId,
    action,
    targetNodeIds: [...targetNodeIds],
    provenance: clone(provenance),
    inputPayload: inputPayload !== null ? clone(inputPayload) : null,
    inputHash: sha256Hex(JSON.stringify(inputPayload ?? { action, targetNodeIds })),
    outputHash: revisionHash,
    contradictionSummary: {
      hasBlockingContradictions: contradictionReport.hasBlockingContradictions,
      provenCount: contradictionReport.provenContradictions.length,
      suspectedCount: contradictionReport.suspectedIncompatibilities.length,
      insufficientCount: contradictionReport.insufficientInformation.length,
    },
    recalibrationTrace: recalibrationTrace ? clone(recalibrationTrace) : null,
    notes,
  };

  session.turns.push(turnRecord);
  session.revisions.push({
    revision: rev,
    turnIndex,
    revisionHash,
    rawIntent: session.graph.rawIntent,
    domain: session.graph.domain,
    compiledStale: session.graph.compiledStale,
    nodes: clone(session.graph.nodes),
    recalibrationTrace: recalibrationTrace ? clone(recalibrationTrace) : null,
  });

  return { turnRecord, contradictionReport, revisionHash };
}

function recalibrateDependents(session, rootNodeId, reason) {
  const newRev = session.currentRevision + 1;
  const queue = [{ id: rootNodeId, depth: 0, via: null }];
  const visited = new Set([rootNodeId]);
  const affected = [];

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const n of session.graph.nodes) {
      if ((n.dependsOn || []).includes(cur.id) && !visited.has(n.nodeId)) {
        visited.add(n.nodeId);
        if (n.status !== 'WITHDRAWN' && n.status !== 'REJECTED') {
          const previousStatus = n.status;
          n.status = 'STALE';
          n.confirmationInvalidatedAtRevision = newRev;
          n.confirmationMode = null;
          n.staleReason = reason;
          n.lastModifiedRevision = newRev;
          affected.push({
            nodeId: n.nodeId,
            depth: cur.depth + 1,
            via: cur.id,
            previousStatus,
            newStatus: 'STALE',
          });
        }
        queue.push({ id: n.nodeId, depth: cur.depth + 1, via: cur.id });
      }
    }
  }

  const affectedSet = new Set(affected.map((a) => a.nodeId));
  const preservedUnaffectedNodes = session.graph.nodes
    .filter((n) => n.nodeId !== rootNodeId && !affectedSet.has(n.nodeId))
    .map((n) => ({ nodeId: n.nodeId, status: n.status }));

  session.graph.compiledStale = true;
  for (const binding of session.pipelineBindings) {
    if (binding.boundRevision < newRev && !binding.staleByGraphRevision) {
      binding.staleByGraphRevision = true;
      binding.invalidatedAtRevision = newRev;
      binding.invalidationReason = reason;
    }
  }

  return {
    rootNodeId,
    targetRevision: newRev,
    reason,
    affectedNodes: affected.sort((a, b) => a.depth - b.depth || a.nodeId.localeCompare(b.nodeId)),
    preservedUnaffectedNodes,
  };
}

export function createMultiTurnSession({ sessionId = `mt-${crypto.randomUUID()}`, rawIntent, operatorId = 'operator-1', contradictionRegistry = createDefaultContradictionRegistry() } = {}) {
  if (typeof rawIntent !== 'string' || !rawIntent.trim()) {
    throw new Error('INVALID_INPUT: rawIntent must be a non-empty string');
  }
  const domain = isUnsupportedDomain(rawIntent) ? 'UNSUPPORTED_NON_WEBSITE' : 'WEBSITE_ENGINEERING';
  const session = {
    sessionId,
    currentRevision: 0,
    turns: [],
    revisions: [],
    blockedProposals: [],
    contradictionResolutions: [],
    pipelineBindings: [],
    contradictionRegistry,
    graph: {
      rawIntent: rawIntent.trim(),
      domain,
      compiledStale: false,
      exclusionPairs: [],
      nodes: [
        {
          nodeId: 'req-objective',
          type: 'OBJECTIVE',
          label: 'Primary Objective',
          value: rawIntent.trim(),
          status: 'INFERRED',
          blocking: true,
          essential: true,
          dependsOn: [],
          uncertainty: { level: 'LOW', reason: 'Initial human intent (awaiting confirmation)' },
          proposedBy: 'HUMAN_INITIAL_INTENT',
          createdRevision: 1,
          lastModifiedRevision: 1,
          valueModifiedAtRevision: 1,
          confirmedAtRevision: null,
          confirmationMode: null,
          revisionHistory: [],
        },
      ],
    },
  };

  if (domain === 'UNSUPPORTED_NON_WEBSITE') {
    session.graph.nodes.push({
      nodeId: 'q-domain-expert',
      type: 'ASSUMPTION',
      label: 'Unsupported Domain Capability Boundary',
      value: 'Domain-specific engineering pack required',
      status: 'OPEN',
      blocking: true,
      essential: true,
      dependsOn: ['req-objective'],
      uncertainty: { level: 'HIGH', reason: 'Outside WEBSITE_ENGINEERING domain' },
      unsupportedDomain: true,
      proposedBy: 'RULE',
      createdRevision: 1,
      lastModifiedRevision: 1,
      confirmedAtRevision: null,
      confirmationMode: null,
      revisionHistory: [],
    });
  }

  recordTurnAndRevision(session, {
    actorType: 'HUMAN_OPERATOR',
    actorId: operatorId,
    action: 'INITIAL_INTENT',
    targetNodeIds: ['req-objective'],
    inputPayload: { rawIntent: session.graph.rawIntent },
  });

  return session;
}

export function applyProposalDeltaToSession(session, { delta, actorType = 'MODEL_PROPOSAL', actorId = 'unknown-model', action = 'MODEL_PROPOSAL_TURN', provenance = [] }) {
  try {
    validateProposedDelta(delta);
  } catch (err) {
    session.blockedProposals.push({
      atRevision: session.currentRevision,
      actorType,
      actorId,
      action,
      reason: err.message,
      rawDelta: clone(delta),
    });
    throw err;
  }

  const nextRev = session.currentRevision + 1;
  const prevNodes = clone(session.graph.nodes);
  const prevBindings = clone(session.pipelineBindings);
  const prevCompiledStale = session.graph.compiledStale;
  const touched = [];
  const recalAffected = [];
  const recalRoots = [];
  const existingById = new Map(session.graph.nodes.map((n) => [n.nodeId, n]));

  try {
    for (const proposed of delta.nodes) {
      if (Array.isArray(proposed.provenance)) {
        for (const p of proposed.provenance) validateProvenance(p);
      }
      const existing = existingById.get(proposed.nodeId);
      if (existing) {
        if (existing.status === 'CONFIRMED') {
          const msg = `Unauthorized silent overwrite blocked: '${proposed.nodeId}' is CONFIRMED`;
          session.blockedProposals.push({
            atRevision: session.currentRevision,
            actorType,
            actorId,
            action,
            reason: msg,
            proposedNode: clone(proposed),
          });
          throw new Error(msg);
        }
        if (existing.unsupportedDomain) {
          throw new Error(`Cannot overwrite unsupportedDomain boundary '${proposed.nodeId}'`);
        }
        const valueChanged = proposed.value !== undefined && proposed.value !== existing.value;
        const depsChanged = Array.isArray(proposed.dependsOn)
          && JSON.stringify([...proposed.dependsOn].sort()) !== JSON.stringify([...(existing.dependsOn || [])].sort());
        if (valueChanged || depsChanged) {
          existing.valueModifiedAtRevision = nextRev;
          const rt = recalibrateDependents(
            session,
            existing.nodeId,
            `Model proposal changed '${existing.nodeId}' (${valueChanged ? 'value' : 'dependsOn'})`,
          );
          if (rt.affectedNodes.length > 0) {
            recalRoots.push(existing.nodeId);
            recalAffected.push(...rt.affectedNodes);
          }
        }
        existing.value = proposed.value !== undefined ? proposed.value : existing.value;
        existing.status = proposed.status || existing.status;
        if (proposed.uncertainty) existing.uncertainty = clone(proposed.uncertainty);
        if (Array.isArray(proposed.dependsOn)) existing.dependsOn = [...proposed.dependsOn];
        if (Array.isArray(proposed.provenance)) existing.provenance = clone(proposed.provenance);
        existing.lastModifiedRevision = nextRev;
        touched.push(existing.nodeId);
      } else {
        const node = {
          ...clone(proposed),
          status: proposed.status || 'OPEN',
          blocking: Boolean(proposed.blocking),
          essential: Boolean(proposed.essential),
          dependsOn: Array.isArray(proposed.dependsOn) ? [...proposed.dependsOn] : [],
          uncertainty: proposed.uncertainty ? clone(proposed.uncertainty) : { level: 'MEDIUM', reason: 'Model proposal' },
          proposedBy: proposed.proposedBy || actorType,
          createdRevision: nextRev,
          lastModifiedRevision: nextRev,
          valueModifiedAtRevision: nextRev,
          confirmedAtRevision: null,
          confirmationMode: null,
          revisionHistory: [],
        };
        session.graph.nodes.push(node);
        existingById.set(node.nodeId, node);
        touched.push(node.nodeId);
      }
    }

    if (detectCycle(session.graph.nodes)) {
      throw new Error('Proposal introduced a dependency cycle');
    }
  } catch (err) {
    session.graph.nodes = prevNodes;
    session.pipelineBindings = prevBindings;
    session.graph.compiledStale = prevCompiledStale;
    throw err;
  }

  const combinedRecalTrace = recalAffected.length > 0
    ? {
        rootNodeId: recalRoots.join(','),
        targetRevision: nextRev,
        reason: `Model proposal updated upstream node(s): ${recalRoots.join(', ')}`,
        affectedNodes: recalAffected,
        preservedUnaffectedNodes: session.graph.nodes
          .filter((n) => !recalRoots.includes(n.nodeId) && !recalAffected.some((a) => a.nodeId === n.nodeId))
          .map((n) => ({ nodeId: n.nodeId, status: n.status })),
      }
    : null;

  return recordTurnAndRevision(session, {
    actorType,
    actorId,
    action,
    targetNodeIds: touched,
    provenance,
    inputPayload: delta,
    recalibrationTrace: combinedRecalTrace,
  });
}

export async function ingestModelTurn(session, { provider, method = 'proposeFollowUp', input = {}, actorType = 'MODEL_PROPOSAL' }) {
  if (!provider || typeof provider[method] !== 'function') {
    throw new Error(`Provider missing required method '${method}'`);
  }
  const contradictionReport = session.contradictionRegistry.evaluate(session.graph);
  const fullInput = method === 'proposeDecomposition'
    ? { rawIntent: input.rawIntent ?? session.graph.rawIntent, signal: input.signal ?? null }
    : {
        graph: clone(session.graph),
        targetNodeId: input.targetNodeId ?? null,
        contradictionReport,
        turnIndex: session.turns.length + 1,
        signal: input.signal ?? null,
      };
  const response = await provider[method](fullInput);
  const prov = response.provenance ? [response.provenance] : [];
  return applyProposalDeltaToSession(session, {
    delta: { nodes: response.nodes },
    actorType,
    actorId: response.modelName ? `${response.providerId}:${response.modelName}` : response.providerId,
    action: method === 'proposeDecomposition' ? 'MODEL_DECOMPOSITION' : 'MODEL_FOLLOW_UP',
    provenance: prov,
  });
}

export function ingestImportedColabTurns(session, importResult) {
  if (!importResult || !importResult.importedOffline || !Array.isArray(importResult.accepted)) {
    throw new Error('Invalid Colab multi-turn import result');
  }
  if (importResult.rejected?.length > 0) {
    throw new Error(`Colab multi-turn import contains ${importResult.rejected.length} rejected turn(s): ${importResult.rejected[0].error}`);
  }
  const summaries = [];
  for (const turn of importResult.accepted) {
    const res = applyProposalDeltaToSession(session, {
      delta: turn.delta,
      actorType: 'COLAB_IMPORT',
      actorId: turn.modelId,
      action: turn.turnType === 'DECOMPOSITION' ? 'COLAB_IMPORT_DECOMPOSITION' : 'COLAB_IMPORT_FOLLOW_UP',
      provenance: [{
        sourceId: `colab-turn-${turn.turnIndex}`,
        sourceType: 'DOC',
        uri: `colab://turn/${turn.turnIndex}`,
        excerpt: JSON.stringify(turn.delta),
        excerptHash: sha256Hex(JSON.stringify(turn.delta)),
      }],
    });
    summaries.push({ turnIndex: turn.turnIndex, revision: res.turnRecord.revision, revisionHash: res.revisionHash });
  }
  return summaries;
}

export function addRequirement(session, { node, actorType = 'HUMAN_OPERATOR', actorId = 'operator-1' }) {
  if (!node || typeof node.nodeId !== 'string' || !node.nodeId.trim()) {
    throw new Error('Requirement nodeId is required');
  }
  if (session.graph.nodes.some((n) => n.nodeId === node.nodeId)) {
    throw new Error(`Requirement '${node.nodeId}' already exists`);
  }
  if (actorType !== 'HUMAN_OPERATOR' && node.status === 'CONFIRMED') {
    throw new Error(`Unauthorized state transition: '${actorType}' cannot add CONFIRMED node '${node.nodeId}'`);
  }
  const nextRev = session.currentRevision + 1;
  const created = {
    ...clone(node),
    status: node.status || 'OPEN',
    blocking: Boolean(node.blocking),
    essential: Boolean(node.essential),
    dependsOn: Array.isArray(node.dependsOn) ? [...node.dependsOn] : [],
    uncertainty: node.uncertainty ? clone(node.uncertainty) : { level: 'MEDIUM', reason: 'Added requirement' },
    proposedBy: actorType,
    createdRevision: nextRev,
    lastModifiedRevision: nextRev,
    valueModifiedAtRevision: nextRev,
    confirmedAtRevision: node.status === 'CONFIRMED' ? nextRev : null,
    confirmationMode: node.status === 'CONFIRMED' ? (node.confirmationMode || 'OPERATOR_RECORDED') : null,
    revisionHistory: [],
  };
  session.graph.nodes.push(created);
  if (detectCycle(session.graph.nodes)) {
    session.graph.nodes.pop();
    throw new Error(`Adding requirement '${node.nodeId}' creates a dependency cycle`);
  }
  session.graph.compiledStale = true;
  return recordTurnAndRevision(session, {
    actorType,
    actorId,
    action: 'ADD_REQUIREMENT',
    targetNodeIds: [created.nodeId],
    inputPayload: created,
  });
}

export function applyOperatorClarification(session, { nodeId, value, operatorId = 'operator-1', confirm = false, confirmationMode = 'OPERATOR_RECORDED', rationale = 'Operator clarification' }) {
  if (!CONFIRMATION_MODES.includes(confirmationMode)) {
    throw new Error(`Invalid confirmationMode: ${confirmationMode}`);
  }
  const node = session.graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown requirement node: ${nodeId}`);
  if (node.unsupportedDomain) throw new Error('Unsupported domain capability cannot be bypassed');
  if (node.status === 'WITHDRAWN') throw new Error(`Cannot clarify withdrawn requirement '${nodeId}'`);
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Clarification value for '${nodeId}' must be non-empty`);

  const nextRev = session.currentRevision + 1;
  const prevVal = node.value;
  const valueChanged = prevVal !== value.trim();
  const recalTrace = valueChanged ? recalibrateDependents(session, nodeId, `Clarification changed '${nodeId}' from '${prevVal}' to '${value.trim()}'`) : null;

  node.revisionHistory.push({ revision: nextRev, previousValue: prevVal, newValue: value.trim(), action: 'OPERATOR_CLARIFICATION', actorId: operatorId });
  if (prevVal !== value.trim()) node.valueModifiedAtRevision = nextRev;
  node.value = value.trim();
  node.lastModifiedRevision = nextRev;
  if (confirm) {
    node.status = 'CONFIRMED';
    node.confirmedAtRevision = nextRev;
    node.confirmationMode = confirmationMode;
    node.uncertainty = { level: 'LOW', reason: rationale };
  } else {
    node.status = 'INFERRED';
    node.uncertainty = { level: 'LOW', reason: rationale };
  }
  session.graph.compiledStale = true;

  return recordTurnAndRevision(session, {
    actorType: 'HUMAN_OPERATOR',
    actorId: operatorId,
    action: confirm ? 'OPERATOR_CLARIFY_AND_CONFIRM' : 'OPERATOR_CLARIFY',
    targetNodeIds: [nodeId],
    inputPayload: { nodeId, value: node.value, confirm, confirmationMode, rationale },
    recalibrationTrace: recalTrace,
  });
}

export function confirmRequirement(session, { nodeId, value = undefined, operatorId = 'operator-1', confirmationMode = 'OPERATOR_RECORDED', rationale = 'Explicit confirmation' }) {
  if (!CONFIRMATION_MODES.includes(confirmationMode)) {
    throw new Error(`Invalid confirmationMode: ${confirmationMode}`);
  }
  const node = session.graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown requirement node: ${nodeId}`);
  if (node.unsupportedDomain) throw new Error('Unsupported domain capability cannot be bypassed');
  if (node.status === 'WITHDRAWN' || node.status === 'REJECTED') {
    throw new Error(`Cannot confirm ${node.status} requirement '${nodeId}'`);
  }
  const finalValue = value !== undefined ? String(value).trim() : (typeof node.value === 'string' ? node.value.trim() : '');
  if (!finalValue) {
    throw new Error(`Cannot confirm requirement '${nodeId}' with empty value`);
  }

  const nextRev = session.currentRevision + 1;
  const prevTrimmed = node.value !== null && node.value !== undefined ? String(node.value).trim() : null;
  const valueChanged = prevTrimmed !== finalValue;
  const recalTrace = valueChanged ? recalibrateDependents(session, nodeId, `Confirmation changed value of '${nodeId}'`) : null;

  node.revisionHistory.push({ revision: nextRev, previousValue: node.value, newValue: finalValue, action: 'CONFIRM', actorId: operatorId });
  if (valueChanged) node.valueModifiedAtRevision = nextRev;
  node.value = finalValue;
  node.status = 'CONFIRMED';
  node.confirmedAtRevision = nextRev;
  node.confirmationMode = confirmationMode;
  node.lastModifiedRevision = nextRev;
  node.staleReason = null;
  node.confirmationInvalidatedAtRevision = null;
  node.uncertainty = { level: 'LOW', reason: rationale };

  if (nodeId === 'req-objective') {
    session.graph.rawIntent = finalValue;
    session.graph.domain = isUnsupportedDomain(finalValue) ? 'UNSUPPORTED_NON_WEBSITE' : 'WEBSITE_ENGINEERING';
  }
  session.graph.compiledStale = true;

  return recordTurnAndRevision(session, {
    actorType: 'HUMAN_OPERATOR',
    actorId: operatorId,
    action: 'CONFIRM_REQUIREMENT',
    targetNodeIds: [nodeId],
    inputPayload: { nodeId, value: finalValue, confirmationMode, rationale },
    recalibrationTrace: recalTrace,
  });
}

export function reviseRequirement(session, { nodeId, newValue, operatorId = 'operator-1', confirm = true, confirmationMode = 'OPERATOR_RECORDED', rationale = 'Upstream requirement revised' }) {
  if (!CONFIRMATION_MODES.includes(confirmationMode)) {
    throw new Error(`Invalid confirmationMode: ${confirmationMode}`);
  }
  if (detectCycle(session.graph.nodes)) throw new Error('Dependency cycle detected prior to revision');
  const node = session.graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown requirement node: ${nodeId}`);
  if (node.unsupportedDomain) throw new Error('Unsupported domain capability cannot be bypassed');
  if (node.status === 'WITHDRAWN') throw new Error(`Cannot revise withdrawn requirement '${nodeId}'`);
  if (typeof newValue !== 'string' || !newValue.trim()) throw new Error(`Revision value for '${nodeId}' must be non-empty`);

  const nextRev = session.currentRevision + 1;
  const prevVal = node.value;
  const recalTrace = recalibrateDependents(session, nodeId, `Upstream '${nodeId}' revised from '${prevVal}' to '${newValue.trim()}'`);

  node.revisionHistory.push({ revision: nextRev, previousValue: prevVal, newValue: newValue.trim(), action: 'REVISE', actorId: operatorId, rationale });
  node.value = newValue.trim();
  node.lastModifiedRevision = nextRev;
  node.valueModifiedAtRevision = nextRev;
  if (confirm) {
    node.status = 'CONFIRMED';
    node.confirmedAtRevision = nextRev;
    node.confirmationMode = confirmationMode;
    node.uncertainty = { level: 'LOW', reason: rationale };
  } else {
    node.status = 'INFERRED';
    node.confirmedAtRevision = null;
    node.confirmationMode = null;
  }

  if (nodeId === 'req-objective') {
    session.graph.rawIntent = node.value;
    session.graph.domain = isUnsupportedDomain(node.value) ? 'UNSUPPORTED_NON_WEBSITE' : 'WEBSITE_ENGINEERING';
  }
  session.graph.compiledStale = true;

  return recordTurnAndRevision(session, {
    actorType: 'HUMAN_OPERATOR',
    actorId: operatorId,
    action: 'REVISE_REQUIREMENT',
    targetNodeIds: [nodeId, ...recalTrace.affectedNodes.map((a) => a.nodeId)],
    inputPayload: { nodeId, previousValue: prevVal, newValue: node.value, confirm, confirmationMode, rationale },
    recalibrationTrace: recalTrace,
  });
}

export function withdrawRequirement(session, { nodeId, operatorId = 'operator-1', reason = 'Operator withdrew requirement' }) {
  const node = session.graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown requirement node: ${nodeId}`);
  if (node.status === 'WITHDRAWN') throw new Error(`Requirement '${nodeId}' is already WITHDRAWN`);

  const nextRev = session.currentRevision + 1;
  const recalTrace = recalibrateDependents(session, nodeId, `Prerequisite '${nodeId}' withdrawn: ${reason}`);

  node.revisionHistory.push({ revision: nextRev, previousValue: node.value, previousStatus: node.status, action: 'WITHDRAW', actorId: operatorId, reason });
  node.status = 'WITHDRAWN';
  node.withdrawnReason = reason;
  node.withdrawnAtRevision = nextRev;
  node.confirmationMode = null;
  node.confirmedAtRevision = null;
  node.lastModifiedRevision = nextRev;
  node.valueModifiedAtRevision = nextRev;
  session.graph.compiledStale = true;

  return recordTurnAndRevision(session, {
    actorType: 'HUMAN_OPERATOR',
    actorId: operatorId,
    action: 'WITHDRAW_REQUIREMENT',
    targetNodeIds: [nodeId, ...recalTrace.affectedNodes.map((a) => a.nodeId)],
    inputPayload: { nodeId, reason },
    recalibrationTrace: recalTrace,
  });
}

export function resolveContradiction(session, { ruleId, targetUpdates = [], operatorId = 'operator-1', confirmationMode = 'OPERATOR_RECORDED', rationale = 'Operator resolved contradiction' }) {
  if (!Array.isArray(targetUpdates) || targetUpdates.length === 0) {
    throw new Error('resolveContradiction requires non-empty targetUpdates');
  }
  const beforeReport = session.contradictionRegistry.evaluate(session.graph);
  const matchingBefore = beforeReport.blockingContradictions.filter((c) => c.ruleId === ruleId);
  if (matchingBefore.length === 0) {
    throw new Error(`No active blocking contradiction found for ruleId '${ruleId}'`);
  }

  const updateTraces = [];
  for (const upd of targetUpdates) {
    if (upd.action === 'WITHDRAW') {
      const r = withdrawRequirement(session, { nodeId: upd.nodeId, operatorId, reason: upd.reason || rationale });
      updateTraces.push({ nodeId: upd.nodeId, action: 'WITHDRAW', revision: r.turnRecord.revision });
    } else if (upd.action === 'REVISE_AND_CONFIRM') {
      const r = reviseRequirement(session, { nodeId: upd.nodeId, newValue: upd.newValue, operatorId, confirm: true, confirmationMode, rationale: upd.rationale || rationale });
      updateTraces.push({ nodeId: upd.nodeId, action: 'REVISE_AND_CONFIRM', revision: r.turnRecord.revision });
    } else if (upd.action === 'CONFIRM') {
      const r = confirmRequirement(session, { nodeId: upd.nodeId, value: upd.value, operatorId, confirmationMode, rationale: upd.rationale || rationale });
      updateTraces.push({ nodeId: upd.nodeId, action: 'CONFIRM', revision: r.turnRecord.revision });
    } else if (upd.action === 'REANCHOR_DEPENDS_ON') {
      const node = session.graph.nodes.find((n) => n.nodeId === upd.nodeId);
      if (!node) throw new Error(`Unknown node '${upd.nodeId}'`);
      const nextRev = session.currentRevision + 1;
      node.dependsOn = [...(upd.dependsOn || [])];
      node.lastModifiedRevision = nextRev;
      node.status = upd.confirm ? 'CONFIRMED' : 'INFERRED';
      if (upd.confirm) {
        node.confirmedAtRevision = nextRev;
        node.confirmationMode = confirmationMode;
      }
      const r = recordTurnAndRevision(session, {
        actorType: 'HUMAN_OPERATOR',
        actorId: operatorId,
        action: 'REANCHOR_DEPENDENCY',
        targetNodeIds: [upd.nodeId],
        inputPayload: upd,
      });
      updateTraces.push({ nodeId: upd.nodeId, action: 'REANCHOR_DEPENDS_ON', revision: r.turnRecord.revision });
    } else {
      throw new Error(`Unsupported contradiction resolution action: ${upd.action}`);
    }
  }

  const afterReport = session.contradictionRegistry.evaluate(session.graph);
  const resolutionRecord = {
    ruleId,
    resolvedAtRevision: session.currentRevision,
    operatorId,
    rationale,
    updateTraces,
    stillBlockedForRule: afterReport.blockingContradictions.some((c) => c.ruleId === ruleId),
    remainingBlockingContradictions: afterReport.blockingContradictions.length,
  };
  session.contradictionResolutions.push(resolutionRecord);
  return { resolutionRecord, contradictionReport: afterReport };
}

export function assessSessionReadiness(session) {
  const graph = session.graph;
  const contradictionReport = session.contradictionRegistry.evaluate(graph);

  // Check essential withdrawn nodes (if an essential node was withdrawn, it cannot compile unless restored)
  const withdrawnEssential = graph.nodes.filter((n) => n.status === 'WITHDRAWN' && (n.essential || n.nodeId === 'req-objective'));
  if (withdrawnEssential.length > 0) {
    return {
      engineeringReady: false,
      classification: 'BLOCKED_WITHDRAWN_ESSENTIAL_REQUIREMENT',
      blockingOpen: withdrawnEssential.map((n) => n.nodeId),
      stoppingReason: 'ESSENTIAL_REQUIREMENT_WITHDRAWN',
      contradictionReport,
    };
  }

  if (detectCycle(graph.nodes)) {
    return {
      engineeringReady: false,
      classification: 'BLOCKED_DEPENDENCY_CYCLE',
      blockingOpen: [],
      stoppingReason: 'DEPENDENCY_CYCLE',
      contradictionReport,
    };
  }

  if (contradictionReport.hasBlockingContradictions) {
    const blockingIds = [...new Set(contradictionReport.blockingContradictions.flatMap((c) => c.nodeIds))];
    const hasStaleOnly = contradictionReport.blockingContradictions.every((c) => c.category === 'STALE_CONFIRMATIONS');
    return {
      engineeringReady: false,
      classification: hasStaleOnly ? 'BLOCKED_STALE_REQUIREMENTS' : 'BLOCKED_CONTRADICTION',
      blockingOpen: blockingIds,
      stoppingReason: hasStaleOnly ? 'STALE_CONFIRMATION_REVALIDATION_REQUIRED' : 'UNRESOLVED_BLOCKING_CONTRADICTION',
      contradictionReport,
    };
  }

  const activeNodes = graph.nodes.filter((n) => n.status !== 'WITHDRAWN' && n.status !== 'REJECTED');
  const highUnc = activeNodes.filter((n) => n.blocking && n.uncertainty?.level === 'HIGH').map((n) => n.nodeId);
  if (highUnc.length > 0) {
    return {
      engineeringReady: false,
      classification: 'BLOCKED_HIGH_UNCERTAINTY',
      blockingOpen: highUnc,
      stoppingReason: 'HIGH_UNCERTAINTY',
      contradictionReport,
    };
  }

  const unresolvedBlocking = activeNodes.filter((n) => (n.blocking || n.status === 'STALE') && n.status !== 'CONFIRMED').map((n) => n.nodeId);
  if (unresolvedBlocking.length > 0) {
    return {
      engineeringReady: false,
      classification: 'BLOCKED_UNRESOLVED_REQUIREMENTS',
      blockingOpen: unresolvedBlocking,
      stoppingReason: 'OPEN_BLOCKING_NODES',
      contradictionReport,
    };
  }

  const confirmedModes = activeNodes.filter((n) => n.status === 'CONFIRMED').map((n) => n.confirmationMode);
  return {
    engineeringReady: true,
    classification: 'ENGINEERING_READY',
    blockingOpen: [],
    stoppingReason: 'ALL_BLOCKING_CONFIRMED',
    contradictionReport,
    confirmationAudit: {
      scriptedDemoCount: confirmedModes.filter((m) => m === 'SCRIPTED_DEMO').length,
      operatorRecordedCount: confirmedModes.filter((m) => m === 'OPERATOR_RECORDED').length,
      independentHumanApprovalVerified: false,
    },
  };
}

export function computeSessionBindingToken({ sessionId, compiledAtRevision, compiledFromRevisionHash }) {
  return sha256Hex(JSON.stringify({ sessionId, compiledAtRevision, compiledFromRevisionHash }));
}

function buildProjectedGraphForP21(session, sessionBindingToken) {
  const nodes = session.graph.nodes.map((n) => (n.status === 'WITHDRAWN'
    ? { ...clone(n), status: 'REJECTED', blocking: false, uncertainty: { level: 'LOW', reason: `Withdrawn: ${n.withdrawnReason || 'operator'}` } }
    : clone(n)));
  nodes.push({
    nodeId: 'req-session-binding',
    type: 'CONSTRAINT',
    label: 'Originating Session & Revision Binding',
    value: sessionBindingToken,
    status: 'CONFIRMED',
    blocking: true,
    dependsOn: ['req-objective'],
    uncertainty: { level: 'LOW', reason: 'Deterministic session-to-contract binding' },
    provenance: [],
  });
  return {
    rawIntent: session.graph.rawIntent,
    domain: session.graph.domain,
    nodes,
  };
}

export function compileSessionContract(session, { taskId, projectDir, scope, gateBindings }) {
  const readiness = assessSessionReadiness(session);
  if (!readiness.engineeringReady) {
    throw new Error(`Fail-closed compilation rejected: ${readiness.classification} (${readiness.stoppingReason})`);
  }

  const originRevisionHash = session.revisions[session.revisions.length - 1].revisionHash;
  const sessionBindingToken = computeSessionBindingToken({
    sessionId: session.sessionId,
    compiledAtRevision: session.currentRevision,
    compiledFromRevisionHash: originRevisionHash,
  });
  const projectedGraph = buildProjectedGraphForP21(session, sessionBindingToken);

  const compiled = compileIntentGraphToContract({
    taskId,
    projectDir,
    scope,
    graph: projectedGraph,
    gateBindings,
  });

  session.graph.compiledStale = false;
  return {
    ...compiled,
    sessionId: session.sessionId,
    compiledAtRevision: session.currentRevision,
    compiledFromRevisionHash: originRevisionHash,
    sessionBindingToken,
    confirmationAudit: readiness.confirmationAudit,
    actualVerifiedComplete: false,
  };
}

export function bindOfflinePipeline(session, compiled) {
  if (!compiled || typeof compiled !== 'object' || !compiled.contractPayload) {
    throw new Error('INVALID_CONTRACT: compiled contract object required');
  }
  const actualContractHash = sha256Hex(JSON.stringify(compiled.contractPayload));
  if (compiled.contractHash !== actualContractHash) {
    throw new Error('CONTRACT_TAMPERED_REJECTED: contractHash mismatch');
  }
  if (typeof compiled.sessionId !== 'string' || compiled.sessionId !== session.sessionId) {
    throw new Error(`CROSS_SESSION_CONTRACT_REJECTED: contract belongs to session '${compiled.sessionId ?? 'unknown'}', cannot bind to '${session.sessionId}'`);
  }
  if (compiled.compiledAtRevision !== session.currentRevision) {
    throw new Error(`STALE_REVISION_CONTRACT_REJECTED: contract compiled at rev ${compiled.compiledAtRevision}, session is at rev ${session.currentRevision}`);
  }
  const currentRevHash = session.revisions[session.revisions.length - 1]?.revisionHash;
  if (compiled.compiledFromRevisionHash !== currentRevHash) {
    throw new Error(`REVISION_HASH_MISMATCH_REJECTED: contract revision hash '${compiled.compiledFromRevisionHash}' does not match session '${currentRevHash}'`);
  }

  const expectedBindingToken = computeSessionBindingToken({
    sessionId: session.sessionId,
    compiledAtRevision: session.currentRevision,
    compiledFromRevisionHash: currentRevHash,
  });
  const expectedProjected = buildProjectedGraphForP21(session, expectedBindingToken);
  const expectedCompiled = compileIntentGraphToContract({
    taskId: compiled.contractPayload.taskId,
    projectDir: compiled.contractPayload.projectDir,
    scope: compiled.contractPayload.scope,
    graph: expectedProjected,
    gateBindings: compiled.contractPayload.gates,
  });

  if (
    !compiled.contractPayload.mandatoryRequirements.includes(`req-session-binding: ${expectedBindingToken}`)
    || compiled.traceabilityDigest !== expectedCompiled.traceabilityDigest
    || compiled.contractHash !== expectedCompiled.contractHash
  ) {
    throw new Error('FORGED_SESSION_CONTRACT_BINDING_REJECTED: compiled contract payload does not match originating session and graph state');
  }

  const dryRun = createOfflinePipelineDryRun(compiled);
  const binding = {
    simulationId: dryRun.simulationId,
    boundSessionId: session.sessionId,
    boundRevision: compiled.compiledAtRevision,
    boundRevisionHash: compiled.compiledFromRevisionHash,
    boundContractHash: compiled.contractHash,
    staleByGraphRevision: false,
    invalidatedAtRevision: null,
    invalidationReason: null,
  };
  session.pipelineBindings.push(binding);

  function isBindingCurrent() {
    const liveRevHash = session.revisions[session.revisions.length - 1]?.revisionHash;
    return !binding.staleByGraphRevision
      && session.sessionId === binding.boundSessionId
      && session.currentRevision === binding.boundRevision
      && liveRevHash === binding.boundRevisionHash;
  }

  return {
    simulationId: dryRun.simulationId,
    boundSessionId: binding.boundSessionId,
    boundRevision: binding.boundRevision,
    boundRevisionHash: binding.boundRevisionHash,
    boundContractHash: binding.boundContractHash,
    getNextAuthorizedAction() {
      if (!isBindingCurrent()) {
        return { blocked: true, reason: 'STALE_CONTRACT_AFTER_REVISION', boundRevision: binding.boundRevision, currentRevision: session.currentRevision };
      }
      return dryRun.getNextAuthorizedAction();
    },
    recordSyntheticReceipt(receiptInput) {
      if (!isBindingCurrent()) {
        throw new Error(`STALE_CONTRACT_AFTER_REVISION: contract compiled at rev ${binding.boundRevision}, session is at rev ${session.currentRevision}`);
      }
      return dryRun.recordSyntheticReceipt(receiptInput);
    },
    assessDryRunCompletion() {
      const base = dryRun.assessDryRunCompletion();
      if (!isBindingCurrent()) {
        return {
          ...base,
          simulatedReady: false,
          classification: 'DRY_RUN_STALE_INVALIDATED',
          actualVerifiedComplete: false,
          invalidationReason: binding.invalidationReason || 'Graph revised after contract compilation',
        };
      }
      return {
        ...base,
        actualVerifiedComplete: false,
        confirmationAudit: compiled.confirmationAudit,
      };
    },
  };
}

export function exportPersistedSession(session) {
  return {
    schemaVersion: '1.0.0',
    sessionId: session.sessionId,
    rawIntent: session.revisions[0]?.rawIntent || session.graph.rawIntent,
    operatorId: session.turns[0]?.actorId || 'operator-1',
    registeredRules: session.contradictionRegistry.listRules(),
    turns: clone(session.turns),
    revisions: clone(session.revisions),
    blockedProposals: clone(session.blockedProposals),
    contradictionResolutions: clone(session.contradictionResolutions),
  };
}

export function replayPersistedSession(persisted, { contradictionRegistry = createDefaultContradictionRegistry() } = {}) {
  if (!persisted || persisted.schemaVersion !== '1.0.0' || !Array.isArray(persisted.turns) || persisted.turns.length === 0) {
    throw new Error('Invalid persisted session export for offline replay');
  }
  if (!Array.isArray(persisted.revisions) || persisted.revisions.length !== persisted.turns.length) {
    throw new Error('PERSISTED_REVISION_COUNT_MISMATCH: revisions length must match turns length');
  }
  if (Array.isArray(persisted.registeredRules)) {
    const expectedRules = JSON.stringify(persisted.registeredRules);
    const actualRules = JSON.stringify(contradictionRegistry.listRules());
    if (expectedRules !== actualRules) {
      throw new Error('RULE_CONFIGURATION_MISMATCH: persisted contradiction rules do not match replay registry');
    }
  }

  for (let i = 0; i < persisted.turns.length; i += 1) {
    const t = persisted.turns[i];
    const r = persisted.revisions[i];
    if (t.turnIndex !== i + 1 || t.revision !== i + 1 || r.revision !== i + 1 || r.turnIndex !== i + 1) {
      throw new Error(`TURN_OR_REVISION_SEQUENCE_CORRUPTION at index ${i}`);
    }
    const expectedInputHash = sha256Hex(JSON.stringify(t.inputPayload ?? { action: t.action, targetNodeIds: t.targetNodeIds }));
    if (t.inputHash !== expectedInputHash) {
      throw new Error(`TAMPERED_TURN_INPUT_HASH at turn ${t.turnIndex}: expected ${expectedInputHash}, got ${t.inputHash}`);
    }
    if (t.outputHash !== r.revisionHash) {
      throw new Error(`TAMPERED_TURN_OUTPUT_HASH at turn ${t.turnIndex}: turn outputHash does not match revisionHash`);
    }
  }

  const initTurn = persisted.turns[0];
  if (initTurn.action !== 'INITIAL_INTENT') {
    throw new Error('Persisted session must begin with INITIAL_INTENT');
  }
  const replayed = createMultiTurnSession({
    sessionId: persisted.sessionId,
    rawIntent: initTurn.inputPayload?.rawIntent || persisted.rawIntent,
    operatorId: initTurn.actorId || persisted.operatorId,
    contradictionRegistry,
  });
  if (replayed.revisions[0].revisionHash !== initTurn.outputHash) {
    throw new Error(`TAMPERED_TURN_OUTPUT_HASH at turn 1: replayed hash ${replayed.revisions[0].revisionHash} != persisted ${initTurn.outputHash}`);
  }

  for (let idx = 1; idx < persisted.turns.length; idx += 1) {
    const t = persisted.turns[idx];
    const p = t.inputPayload || {};
    if (t.action === 'MODEL_DECOMPOSITION' || t.action === 'MODEL_FOLLOW_UP' || t.action === 'MODEL_PROPOSAL_TURN' || t.action === 'COLAB_IMPORT_DECOMPOSITION' || t.action === 'COLAB_IMPORT_FOLLOW_UP') {
      applyProposalDeltaToSession(replayed, { delta: p, actorType: t.actorType, actorId: t.actorId, action: t.action, provenance: t.provenance || [] });
    } else if (t.action === 'ADD_REQUIREMENT') {
      addRequirement(replayed, { node: p, actorType: t.actorType, actorId: t.actorId });
    } else if (t.action === 'OPERATOR_CLARIFY' || t.action === 'OPERATOR_CLARIFY_AND_CONFIRM') {
      applyOperatorClarification(replayed, { nodeId: p.nodeId, value: p.value, operatorId: t.actorId, confirm: Boolean(p.confirm), confirmationMode: p.confirmationMode || 'OPERATOR_RECORDED', rationale: p.rationale });
    } else if (t.action === 'CONFIRM_REQUIREMENT') {
      confirmRequirement(replayed, { nodeId: p.nodeId, value: p.value, operatorId: t.actorId, confirmationMode: p.confirmationMode || 'OPERATOR_RECORDED', rationale: p.rationale });
    } else if (t.action === 'REVISE_REQUIREMENT') {
      reviseRequirement(replayed, { nodeId: p.nodeId, newValue: p.newValue, operatorId: t.actorId, confirm: p.confirm !== false, confirmationMode: p.confirmationMode || 'OPERATOR_RECORDED', rationale: p.rationale });
    } else if (t.action === 'WITHDRAW_REQUIREMENT') {
      withdrawRequirement(replayed, { nodeId: p.nodeId, operatorId: t.actorId, reason: p.reason });
    } else if (t.action === 'REANCHOR_DEPENDENCY') {
      const node = replayed.graph.nodes.find((n) => n.nodeId === p.nodeId);
      node.dependsOn = [...(p.dependsOn || [])];
      node.lastModifiedRevision = replayed.currentRevision + 1;
      node.status = p.confirm ? 'CONFIRMED' : 'INFERRED';
      if (p.confirm) {
        node.confirmedAtRevision = node.lastModifiedRevision;
        node.confirmationMode = 'OPERATOR_RECORDED';
      }
      recordTurnAndRevision(replayed, { actorType: t.actorType, actorId: t.actorId, action: t.action, targetNodeIds: t.targetNodeIds, inputPayload: p });
    } else {
      throw new Error(`Unsupported persisted turn action during offline replay: ${t.action}`);
    }

    const replayedRev = replayed.revisions[idx];
    if (replayedRev.revisionHash !== t.outputHash) {
      throw new Error(`TAMPERED_TURN_OUTPUT_HASH at turn ${t.turnIndex}: replayed ${replayedRev.revisionHash} != persisted ${t.outputHash}`);
    }
  }

  replayed.blockedProposals = (persisted.blockedProposals || []).map((bp) => ({
    ...clone(bp),
    replayedHistoricalRejection: true,
  }));
  replayed.replayMetadata = {
    isReplayedState: true,
    verifiedOriginalLiveSession: false,
    historicalAuditContinuity: 'REPLAYED_FROM_VERIFIED_PERSISTED_RECORDS',
    preservedBlockedProposalsCount: replayed.blockedProposals.length,
  };

  const origHashes = persisted.revisions.map((r) => r.revisionHash);
  const replayedHashes = replayed.revisions.map((r) => r.revisionHash);
  return {
    replayedSession: replayed,
    isReplayedState: true,
    verifiedOriginalLiveSession: false,
    historicalAuditContinuity: 'REPLAYED_FROM_VERIFIED_PERSISTED_RECORDS',
    preservedBlockedProposalsCount: replayed.blockedProposals.length,
    revisionHashesMatch: JSON.stringify(origHashes) === JSON.stringify(replayedHashes),
    finalHashMatch: origHashes[origHashes.length - 1] === replayedHashes[replayedHashes.length - 1],
    freshModelCalls: 0,
  };
}

export async function replayMultiTurnSession(script) {
  const session = createMultiTurnSession({
    sessionId: script.sessionId || 'deterministic-replay-session',
    rawIntent: script.rawIntent,
    operatorId: script.operatorId || 'replay-operator',
  });

  for (const step of script.steps || []) {
    if (step.type === 'MODEL_TURN') {
      await ingestModelTurn(session, step.params);
    } else if (step.type === 'ADD_REQUIREMENT') {
      addRequirement(session, step.params);
    } else if (step.type === 'CLARIFY') {
      applyOperatorClarification(session, step.params);
    } else if (step.type === 'CONFIRM') {
      confirmRequirement(session, step.params);
    } else if (step.type === 'REVISE') {
      reviseRequirement(session, step.params);
    } else if (step.type === 'WITHDRAW') {
      withdrawRequirement(session, step.params);
    } else if (step.type === 'RESOLVE_CONTRADICTION') {
      resolveContradiction(session, step.params);
    } else {
      throw new Error(`Unknown replay step type: ${step.type}`);
    }
  }

  return session;
}
