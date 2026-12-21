/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s45-baseline-'));
const KEY = 'stage4.5-baseline-state-key-0123456789abcdef';
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];
const okScript = path.join(d, 'ok.mjs');
fs.writeFileSync(okScript, "console.log('ok');\n", 'utf8');

const observations = {};

try {
  const uPath = path.join(d, 'unified.json');
  const aPath = path.join(d, 'authority.json');

  const svc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'independent-op-secret-not-given-to-agent',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
    approvedScripts: [okScript],
  });

  svc.initializeProject({
    projectId: 's45-base',
    workspaceRoot: d,
    conversationId: 'c1',
    sessionId: 's1',
    intent: 'Build deterministic portfolio website',
  });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });

  // 1. Agent claims expectedOperatorId without secret, signature, or human participation
  svc.authorizeWork({
    operatorId: 'Mohammad Rehan',
    scope: 'ARBITRARY_SCOPE',
    mode: 'COOPERATIVE_HUMAN_APPROVAL',
  });
  svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
  svc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'UNIT' });
  svc.exportAuthenticatedRecord();
  const compClaimed = svc.completeProject();
  observations.claimedOperatorWithoutSecretCompletes = compClaimed.completed === true;
  observations.claimedOperatorReason = compClaimed.reason;

  // 2. Completely arbitrary spoofed operatorId (not matching expectedOperatorId)
  svc.reviseRequirement({
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark',
  });
  observations.revisionInvalidatedPriorAuth = svc.engine.core.state.authorizations.every((a) => a.valid === false);

  svc.compileAndBind({ gateBindings: gates });
  svc.authorizeWork({
    operatorId: 'Unverified-Automated-Agent',
    scope: 'UNREQUESTED_SCOPE',
    mode: 'SCRIPTED_DEMO',
  });
  svc.defineAcceptanceConditions([{ id: 'UNIT', requirementId: 'REQ-1', mandatory: true }]);
  svc.executeAndRecordLocalAcceptance({ scriptPath: okScript, conditionId: 'UNIT' });
  svc.exportAuthenticatedRecord();
  const compSpoofed = svc.completeProject();
  observations.mismatchedOperatorAndScriptedDemoCompletes = compSpoofed.completed === true;
  observations.mismatchedOperatorReason = compSpoofed.reason;

  // 3. Scope mismatch is not rejected by completeProject()
  const authRecord = svc.engine.core.state.authorizations.at(-1);
  observations.recordedScope = authRecord.scope;
  observations.recordedMode = authRecord.mode;
  observations.hasCryptographicSignature = Boolean(authRecord.signature);
  observations.hasChallengeNonce = Boolean(authRecord.challenge || authRecord.nonce);
  observations.hasExpiration = Boolean(authRecord.expiresAt);
  observations.engineAuthorityUsedByAuthorizeWork = fs.existsSync(aPath);

  // 4. Revision mismatch rejection still works in unified-core
  svc.reviseRequirement({
    unifiedReqId: 'REQ-1',
    discoveryNodeId: 'req-objective',
    newSpec: 'Build deterministic portfolio website with dark mode and footer',
  });
  svc.exportAuthenticatedRecord();
  const compAfterRevise = svc.completeProject();
  observations.reviseBlocksCompletion = compAfterRevise.completed === false;
  observations.reviseBlockReason = compAfterRevise.reason;

  // 5. Unauthorized policy change via constructor/direct property (no operator approval required)
  svc.semanticPolicy.requireSemanticCorrespondence = false;
  observations.policyMutableWithoutOperatorApproval = svc.semanticPolicy.requireSemanticCorrespondence === false;

  assert.equal(observations.claimedOperatorWithoutSecretCompletes, true);
  assert.equal(observations.mismatchedOperatorAndScriptedDemoCompletes, true);
  assert.equal(observations.revisionInvalidatedPriorAuth, true);
  assert.equal(observations.hasCryptographicSignature, false);
  assert.equal(observations.hasChallengeNonce, false);
  assert.equal(observations.hasExpiration, false);
  assert.equal(observations.reviseBlocksCompletion, true);

  console.log(JSON.stringify({ ok: true, milestone: '4.5-A-baseline', observations }, null, 2));
} finally {
  fs.rmSync(d, { recursive: true, force: true });
}
