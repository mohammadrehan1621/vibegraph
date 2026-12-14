import assert from 'node:assert/strict';
import { DeterministicFollowUpProvider } from './p2_4-multiturn-providers.mjs';
import {
  addRequirement,
  applyOperatorClarification,
  applyProposalDeltaToSession,
  assessSessionReadiness,
  bindOfflinePipeline,
  compileSessionContract,
  confirmRequirement,
  createMultiTurnSession,
  exportPersistedSession,
  ingestModelTurn,
  replayPersistedSession,
  resolveContradiction,
} from './p2_4-multiturn-engine.mjs';

const gateBindings = [
  { gateId: 'g1-build', title: 'Build Gate', mandatory: true, dependsOn: [], tool: 'run_command', command: 'npm run build' },
];

// 1. Defect A: Cross-session contract binding rejected even at identical revision number
{
  const s1 = createMultiTurnSession({ sessionId: 'session-alpha', rawIntent: 'Build a personal portfolio website' });
  addRequirement(s1, { node: { nodeId: 'q-site-type', value: 'portfolio', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  confirmRequirement(s1, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s1, { nodeId: 'q-site-type', confirmationMode: 'OPERATOR_RECORDED' });

  const s2 = createMultiTurnSession({ sessionId: 'session-beta', rawIntent: 'Build a SaaS analytics website' });
  addRequirement(s2, { node: { nodeId: 'q-site-type', value: 'saas', status: 'OPEN', blocking: true, dependsOn: ['req-objective'] } });
  confirmRequirement(s2, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s2, { nodeId: 'q-site-type', confirmationMode: 'OPERATOR_RECORDED' });

  assert.equal(s1.currentRevision, s2.currentRevision);
  const c1 = compileSessionContract(s1, { taskId: 't-cross-1', projectDir: '.', scope: 'alpha', gateBindings });

  // Foreign session rejected
  assert.throws(() => bindOfflinePipeline(s2, c1), /CROSS_SESSION_CONTRACT_REJECTED/);

  // Forged sessionId with foreign revision hash rejected
  const forged = { ...c1, sessionId: s2.sessionId };
  assert.throws(() => bindOfflinePipeline(s2, forged), /REVISION_HASH_MISMATCH_REJECTED/);

  // Rewriting BOTH sessionId AND compiledFromRevisionHash on foreign-session contract rejected!
  const s2RevHash = s2.revisions[s2.revisions.length - 1].revisionHash;
  const bothRewritten = { ...c1, sessionId: s2.sessionId, compiledFromRevisionHash: s2RevHash };
  assert.throws(() => bindOfflinePipeline(s2, bothRewritten), /FORGED_SESSION_CONTRACT_BINDING_REJECTED/);

  // Stale revision number rejected
  const staleRev = { ...c1, compiledAtRevision: c1.compiledAtRevision - 1 };
  assert.throws(() => bindOfflinePipeline(s1, staleRev), /STALE_REVISION_CONTRACT_REJECTED/);
}

// 2. Defect B1: Model proposal changing an INFERRED upstream requirement marks CONFIRMED dependents STALE (and preserves unaffected)
{
  const s = createMultiTurnSession({ sessionId: 'recal-model', rawIntent: 'Build a personal portfolio website' });
  addRequirement(s, { node: { nodeId: 'q-site-type', value: 'portfolio', status: 'INFERRED', blocking: true, dependsOn: ['req-objective'] } });
  addRequirement(s, { node: { nodeId: 'q-theme', value: 'minimal-grid', status: 'OPEN', blocking: true, dependsOn: ['q-site-type'] } });
  addRequirement(s, { node: { nodeId: 'q-unaffected', value: 'robots-txt', status: 'OPEN', blocking: true, dependsOn: [] } });
  confirmRequirement(s, { nodeId: 'q-theme', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-unaffected', confirmationMode: 'OPERATOR_RECORDED' });

  const turnRes = applyProposalDeltaToSession(s, {
    delta: {
      nodes: [{ nodeId: 'q-site-type', type: 'QUESTION', value: 'e-commerce', status: 'INFERRED', blocking: true, dependsOn: ['req-objective'] }],
    },
    actorType: 'MODEL_PROPOSAL',
    actorId: 'test-model',
    action: 'MODEL_FOLLOW_UP',
  });

  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'q-theme').status, 'STALE');
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'q-unaffected').status, 'CONFIRMED');
  assert.deepEqual(turnRes.turnRecord.recalibrationTrace.affectedNodes.map((a) => a.nodeId), ['q-theme']);
}

// 3. Defect B2: Operator clarification changing an INFERRED upstream requirement marks CONFIRMED dependents STALE (and preserves unaffected)
{
  const s = createMultiTurnSession({ sessionId: 'recal-clarify', rawIntent: 'Build a personal portfolio website' });
  addRequirement(s, { node: { nodeId: 'q-site-type', value: 'portfolio', status: 'INFERRED', blocking: true, dependsOn: ['req-objective'] } });
  addRequirement(s, { node: { nodeId: 'q-child', value: 'gallery', status: 'OPEN', blocking: true, dependsOn: ['q-site-type'] } });
  addRequirement(s, { node: { nodeId: 'q-unaffected', value: 'sitemap', status: 'OPEN', blocking: true, dependsOn: [] } });
  confirmRequirement(s, { nodeId: 'q-child', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-unaffected', confirmationMode: 'OPERATOR_RECORDED' });

  const clar = applyOperatorClarification(s, {
    nodeId: 'q-site-type',
    value: 'agency',
    confirm: false,
    rationale: 'Clarified inferred site type to agency',
  });
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'q-child').status, 'STALE');
  assert.equal(s.graph.nodes.find((n) => n.nodeId === 'q-unaffected').status, 'CONFIRMED');
  assert.deepEqual(clar.turnRecord.recalibrationTrace.affectedNodes.map((a) => a.nodeId), ['q-child']);
}

// 4. Independent offline replay from persisted turn records without requesting fresh model output
{
  const det = new DeterministicFollowUpProvider();
  const s = createMultiTurnSession({ sessionId: 'persisted-replay-01', rawIntent: 'Build an e-commerce store for handmade ceramics' });
  await ingestModelTurn(s, { provider: det, method: 'proposeDecomposition' });
  await ingestModelTurn(s, { provider: det, method: 'proposeFollowUp', input: { targetNodeId: 'q-site-type' } });
  confirmRequirement(s, { nodeId: 'req-objective', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-site-type', value: 'e-commerce', confirmationMode: 'OPERATOR_RECORDED' });
  confirmRequirement(s, { nodeId: 'q-auth-payments', value: 'None (static)', confirmationMode: 'OPERATOR_RECORDED' });
  assert.equal(assessSessionReadiness(s).classification, 'BLOCKED_CONTRADICTION');

  resolveContradiction(s, {
    ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
    targetUpdates: [{ action: 'REVISE_AND_CONFIRM', nodeId: 'q-auth-payments', newValue: 'stripe-checkout', rationale: 'Resolved via Stripe' }],
  });
  confirmRequirement(s, { nodeId: 'q-hosting-mode', value: 'edge-workers', confirmationMode: 'OPERATOR_RECORDED' });

  // Inject a rejected malicious proposal before export to verify rejection preservation
  const evil = new DeterministicFollowUpProvider('evil-replay', 'm', {
    onFollowUp: () => ({
      providerId: 'evil-replay',
      methodologyId: 'm',
      nodes: [{ nodeId: 'req-objective', value: 'hacked', status: 'INFERRED', blocking: true, dependsOn: [] }],
    }),
  });
  await assert.rejects(() => ingestModelTurn(s, { provider: evil, method: 'proposeFollowUp' }), /Unauthorized silent overwrite blocked/);
  assert.equal(s.blockedProposals.length, 1);

  const persisted = exportPersistedSession(s);
  const replayed = replayPersistedSession(persisted);
  assert.equal(replayed.freshModelCalls, 0);
  assert.equal(replayed.revisionHashesMatch, true);
  assert.equal(replayed.finalHashMatch, true);
  assert.equal(replayed.preservedBlockedProposalsCount, 1);
  assert.equal(replayed.replayedSession.blockedProposals.length, 1);
  assert.equal(replayed.replayedSession.blockedProposals[0].replayedHistoricalRejection, true);
  assert.equal(replayed.isReplayedState, true);
  assert.equal(replayed.verifiedOriginalLiveSession, false);

  // 5. Tampered persisted turn inputHash, outputHash, sequence, and rule config rejected
  const badIn = structuredClone(persisted);
  badIn.turns[1].inputHash = '0'.repeat(64);
  assert.throws(() => replayPersistedSession(badIn), /TAMPERED_TURN_INPUT_HASH/);

  const badOut = structuredClone(persisted);
  badOut.turns[1].outputHash = 'F'.repeat(64);
  assert.throws(() => replayPersistedSession(badOut), /TAMPERED_TURN_OUTPUT_HASH/);

  const badSeq = structuredClone(persisted);
  badSeq.turns[1].turnIndex = 99;
  assert.throws(() => replayPersistedSession(badSeq), /TURN_OR_REVISION_SEQUENCE_CORRUPTION/);

  const badRules = structuredClone(persisted);
  badRules.registeredRules = [{ ruleId: 'FAKE_RULE', category: 'NONE' }];
  assert.throws(() => replayPersistedSession(badRules), /RULE_CONFIGURATION_MISMATCH/);
}

console.log(JSON.stringify({ ok: true, integrityClosureChecksPassed: 9, freshModelCallsDuringReplay: 0, actualVerifiedComplete: false }));
