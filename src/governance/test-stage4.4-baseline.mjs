/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s44-baseline-'));
const KEY = 'stage4.4-baseline-key-0123456789abcdef';
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

const observations = {};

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
  });

  svc.initializeProject({ projectId: 's44-base', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });
  svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S44_A', mode: 'SCRIPTED_DEMO' });

  const envRev1Seq1 = svc.exportAuthenticatedRecord();

  // Advance to revision 2
  svc.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark' });
  const envRev2Seq2 = svc.exportAuthenticatedRecord();

  // 1. Restoration of an older correctly authenticated record (rollback)
  const rollbackRes = svc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: envRev1Seq1 });
  observations.olderAuthenticatedRecordRollbackAllowed = rollbackRes.revision === 1;

  // Restore back to rev 2
  svc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: envRev2Seq2 });

  // 2. Process restart and authentication sequence continuity
  const svcRestarted = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    stateAuthKey: KEY,
    requireAuthenticatedState: true,
  });
  observations.restartedServiceInitialized = svcRestarted.getStatus().initialized;
  observations.restartedAuthSequence = svcRestarted.authSequence;

  // 3. Corrupted persistent state file
  const corruptPath = path.join(d, 'corrupt.json');
  fs.writeFileSync(corruptPath, '{invalid-json', 'utf8');
  let corruptErr = null;
  try {
    svcRestarted.restoreAuthenticatedRecord({ unifiedStatePath: corruptPath, authorityStatePath: aPath, envelope: envRev2Seq2 });
  } catch (e) {
    corruptErr = e.message;
  }
  observations.corruptFileError = corruptErr;

  // 4. Missing key rejection
  const svcNoKey = new OperationalGovernanceService({
    unifiedStatePath: uPath,
    authorityStatePath: aPath,
    operatorSecret: 'sec',
    expectedOperatorId: 'Mohammad Rehan',
    requireAuthenticatedState: true,
  });
  let missingKeyErr = null;
  try {
    svcNoKey.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: envRev2Seq2 });
  } catch (e) {
    missingKeyErr = e.message;
  }
  observations.missingKeyError = missingKeyErr;

  assert.equal(observations.olderAuthenticatedRecordRollbackAllowed, true);
  assert.equal(observations.restartedServiceInitialized, false);
  assert.equal(observations.restartedAuthSequence, 0);
  assert.equal(observations.missingKeyError, 'AUTHENTICATED_RESTORE_REJECTED:MISSING_STATE_AUTH_KEY');

  console.log(JSON.stringify({ ok: true, milestone: '4.4-A-baseline', observations }, null, 2));
} finally {
  fs.rmSync(d, { recursive: true, force: true });
}
