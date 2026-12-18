/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s44-c-'));
const KEY = 'stage4.4-milestone-c-key-0123456789abcdef';
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

try {
  const uPath = path.join(d, 'unified.json');
  const aPath = path.join(d, 'authority.json');

  const svc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: true,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireTrustedRecovery: true,
  });

  svc.initializeProject({ projectId: 's44-c', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });
  svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S44_C', mode: 'SCRIPTED_DEMO' });
  svc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);

  // 1. Explicit first-time trusted checkpoint commit
  const c1 = svc.commitTrustedCheckpoint({ allowFirstInitialization: true });
  assert.equal(c1.committed, true);
  assert.equal(c1.revision, 1);
  assert.equal(c1.sequence, 1);
  const env1 = svc.lastAuthenticatedEnvelope;

  // 2. Advance revision & commit checkpoint 2
  svc.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark' });
  const c2 = svc.commitTrustedCheckpoint();
  assert.equal(c2.revision, 2);
  assert.equal(c2.sequence, 2);

  // 3. Rejection of older authenticated record when requireTrustedRecovery is enabled
  assert.throws(() => svc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: env1 }), /TRUSTED_RECOVERY_REJECTED:(NOT_COMMITTED_CHECKPOINT|STALE_OR_ROLLBACK_REJECTED)/);

  // 4. Rejection of unauthenticated restoreIntegratedRecord
  assert.throws(() => svc.restoreIntegratedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, exportedRecord: svc.exportIntegratedRecord() }), /AUTHENTICATED_RESTORATION_REQUIRED/);

  // 5. Pre-commit interruption preserves previous committed checkpoint (rev 2)
  svc.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with dark mode and footer' });
  assert.throws(() => svc.commitTrustedCheckpoint({
    writeFn: (targetPath) => {
      if (targetPath === svc.anchorPath) throw new Error('SIMULATED_ANCHOR_FAILURE');
    },
  }), /SIMULATED_ANCHOR_FAILURE/);

  // 6. Recovery by a newly instantiated service in-process
  const svc2 = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: true,
    requireSemanticCorrespondence: true,
    requireVerificationCoverage: true,
    requireTrustedRecovery: true,
  });
  const rec2 = svc2.recoverFromTrustedCheckpoint();
  assert.equal(rec2.projectId, 's44-c');
  assert.equal(rec2.revision, 2);
  assert.equal(svc2.authSequence, 2);
  assert.equal(svc2.verificationObligations.length, 1);

  // 7. Monotonic sequence advancement & current-state correspondence after recovery
  const nextEnv = svc2.exportAuthenticatedRecord();
  assert.equal(nextEnv.sequence, 3);
  assert.equal(svc2.getAuthenticatedStateStatus().ok, true);

  // 8. Genuinely separate Node.js process recovery
  const childScript = `
    import assert from 'node:assert/strict';
    import { OperationalGovernanceService } from './src/governance/operational-service.mjs';
    const svc = new OperationalGovernanceService({
      unifiedStatePath: ${JSON.stringify(uPath)},
      authorityStatePath: ${JSON.stringify(aPath)},
      operatorSecret: 'sec',
      expectedOperatorId: 'Mohammad Rehan',
      stateAuthKey: ${JSON.stringify(KEY)},
      requireAuthenticatedState: true,
      requireTrustedRecovery: true,
    });
    const st = svc.recoverFromTrustedCheckpoint();
    assert.equal(st.projectId, 's44-c');
    assert.equal(st.revision, 2);
    assert.equal(svc.authSequence, 2);
    console.log('CHILD_OK');
  `;
  const childOut = execFileSync('node', ['--input-type=module', '-e', childScript], { encoding: 'utf8' });
  assert.ok(childOut.includes('CHILD_OK'));

  // 9. Missing authentication key rejection
  const svcNoKey = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
  });
  assert.throws(() => svcNoKey.recoverFromTrustedCheckpoint(), /TRUSTED_RECOVERY_REJECTED:MISSING_STATE_AUTH_KEY/);

  // 10. C-IR-001/003: Direct restoreAuthenticatedRecord fails closed when anchor is missing or corrupted
  const missingAnchorSvc = new OperationalGovernanceService({
    unifiedStatePath: path.join(d, 'u-missing.json'),
    authorityStatePath: path.join(d, 'a-missing.json'),
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
  });
  assert.throws(() => missingAnchorSvc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: env1 }), /TRUSTED_RECOVERY_REJECTED:MISSING_CONTINUITY_ANCHOR/);

  // 11. D-IR-001: Recovery into a fresh service with weaker startup policies preserves mandatory protections
  const weakStartupSvc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: false,
    requireTrustedRecovery: false,
    requireSemanticCorrespondence: false,
    requireVerificationCoverage: false,
  });
  weakStartupSvc.recoverFromTrustedCheckpoint();
  assert.equal(weakStartupSvc.authPolicy.requireAuthenticatedState, true);
  assert.equal(weakStartupSvc.recoveryPolicy.requireTrustedRecovery, true);
  assert.equal(weakStartupSvc.semanticPolicy.requireSemanticCorrespondence, true);
  assert.equal(weakStartupSvc.coveragePolicy.requireVerificationCoverage, true);

  // 12. D-IR-002: Cross-project recovery status correspondence
  const otherProjSvc = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: true,
    requireTrustedRecovery: true,
  });
  otherProjSvc.initializeProject({ projectId: 'other-proj', workspaceRoot: d, conversationId: 'c2', sessionId: 's2', intent: 'Build deterministic portfolio website' });
  const crossSt = otherProjSvc.getTrustedRecoveryStatus();
  assert.equal(crossSt.ok, false);
  assert.equal(crossSt.reason, 'CROSS_PROJECT_SUBSTITUTION');

  // 13. Restoration-ordering defect closure: weaker startup config rejects older envelope with requireTrustedRecovery: true
  assert.throws(() => weakStartupSvc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: env1 }), /TRUSTED_RECOVERY_REJECTED:(NOT_COMMITTED_CHECKPOINT|STALE_OR_ROLLBACK_REJECTED)/);

  console.log(JSON.stringify({ ok: true, milestone: '4.4-E-closure', scenariosPassed: 13 }, null, 2));
} finally {
  fs.rmSync(d, { recursive: true, force: true });
}
