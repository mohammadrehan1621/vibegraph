/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OperationalGovernanceService } from './operational-service.mjs';
import { signStateEnvelope, verifyStateEnvelope, assertSupportedJsonValue } from './authenticated-state.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s43-e-'));
const KEY = 'trusted-auth-key-0123456789abcdef';
const UNTRUSTED_KEY = 'attacker-key-0123456789abcdef';
const gates = [{ gateId: 'G1', title: 'Node', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }];

const shaFile = (p) => (fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : null);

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
  });

  svc.initializeProject({ projectId: 's43-e', workspaceRoot: d, conversationId: 'c1', sessionId: 's1', intent: 'Build deterministic portfolio website' });
  svc.defineRequirement({ id: 'REQ-1', title: 'Hero', spec: 'Render <main>' });
  svc.confirmNode({ nodeId: 'req-objective' });
  svc.compileAndBind({ gateBindings: gates });
  svc.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'S43_E', mode: 'SCRIPTED_DEMO' });

  // 1. Valid authenticated state without subsequent changes
  const env1 = svc.exportAuthenticatedRecord();
  assert.equal(svc.getAuthenticatedStateStatus().ok, true);
  assert.equal(svc.getAuthenticatedStateStatus().reason, 'AUTHENTICATED_STATE_VERIFIED');

  // 2. Authoritative state change WITHOUT revision change -> AUTHENTICATED_STATE_PAYLOAD_MISMATCH
  svc.defineVerificationObligations([{ requirementId: 'REQ-1', category: 'UNIT' }]);
  const afterOblig = svc.getAuthenticatedStateStatus();
  assert.equal(afterOblig.ok, false);
  assert.equal(afterOblig.reason, 'AUTHENTICATED_STATE_PAYLOAD_MISMATCH');

  // 3. Explicitly supplied envelope from earlier state -> AUTHENTICATED_STATE_PAYLOAD_MISMATCH
  assert.equal(svc.getAuthenticatedStateStatus({ envelope: env1 }).reason, 'AUTHENTICATED_STATE_PAYLOAD_MISMATCH');

  // 4. Legitimate revision change -> AUTHENTICATED_STATE_REVISION_MISMATCH
  svc.exportAuthenticatedRecord();
  svc.reviseRequirement({ unifiedReqId: 'REQ-1', discoveryNodeId: 'req-objective', newSpec: 'Build deterministic portfolio website with prefers-color-scheme: dark' });
  assert.equal(svc.getAuthenticatedStateStatus().reason, 'AUTHENTICATED_STATE_REVISION_MISMATCH');

  // 5. Caller-supplied stateAuthKey in restoreAuthenticatedRecord is ignored
  const attackerEnv = signStateEnvelope({ projectId: 's43-e', revision: 1, sequence: 1, payload: { forged: true }, stateAuthKey: UNTRUSTED_KEY });
  assert.throws(() => svc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: attackerEnv, stateAuthKey: UNTRUSTED_KEY }), /AUTHENTICATED_RESTORE_REJECTED:AUTHENTICATED_STATE_INVALID/);

  // 6. _authenticated: true or forged Symbol cannot bypass restoreIntegratedRecord
  assert.throws(() => svc.restoreIntegratedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, exportedRecord: svc.exportIntegratedRecord(), _authenticated: true, _authToken: Symbol('AUTH_RESTORE_TOKEN') }), /AUTHENTICATED_RESTORATION_REQUIRED/);

  // 7. Rejected restoration preserves memory, persistent file hashes, policies, and auth context
  const validEnv = svc.exportAuthenticatedRecord();
  const uHashBefore = shaFile(uPath);
  const aHashBefore = shaFile(aPath);
  const downgradeEnv = signStateEnvelope({
    projectId: 's43-e',
    revision: validEnv.revision,
    sequence: 99,
    payload: { ...validEnv.payload, semanticPolicy: { requireSemanticCorrespondence: false } },
    stateAuthKey: KEY,
  });
  assert.throws(() => svc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: downgradeEnv }), /SEMANTIC_POLICY_DOWNGRADE_REJECTED/);
  assert.equal(shaFile(uPath), uHashBefore);
  assert.equal(shaFile(aPath), aHashBefore);
  assert.equal(svc.semanticPolicy.requireSemanticCorrespondence, true);
  assert.equal(svc.coveragePolicy.requireVerificationCoverage, true);
  assert.equal(svc.authPolicy.requireAuthenticatedState, true);
  const authSt = svc.getAuthenticatedStateStatus();
  assert.equal(authSt.ok, true);
  assert.equal('signedAt' in authSt, false);

  const covDowngradeEnv = signStateEnvelope({
    projectId: 's43-e',
    revision: validEnv.revision,
    sequence: 100,
    payload: { ...validEnv.payload, coveragePolicy: { requireVerificationCoverage: false } },
    stateAuthKey: KEY,
  });
  assert.throws(() => svc.restoreAuthenticatedRecord({ unifiedStatePath: uPath, authorityStatePath: aPath, envelope: covDowngradeEnv }), /COVERAGE_POLICY_DOWNGRADE_REJECTED/);

  // 8. Schema & serialization closure
  assert.throws(() => signStateEnvelope({ projectId: 's43-e', revision: Number.MAX_SAFE_INTEGER + 1, sequence: 0, payload: {}, stateAuthKey: KEY }), /INVALID_REVISION/);
  assert.throws(() => signStateEnvelope({ projectId: 's43-e', revision: 0, sequence: -1, payload: {}, stateAuthKey: KEY }), /INVALID_SEQUENCE/);
  const namedArr = [1, 2];
  namedArr.extra = 'bad';
  assert.throws(() => assertSupportedJsonValue(namedArr), /UNSUPPORTED_ARRAY_PROPERTY/);
  const leadingZeroArr = [1];
  leadingZeroArr['01'] = 2;
  assert.throws(() => assertSupportedJsonValue(leadingZeroArr), /UNSUPPORTED_ARRAY_PROPERTY/);
  const accessorObj = {};
  Object.defineProperty(accessorObj, 'x', { get() { return 1; }, enumerable: true });
  assert.throws(() => assertSupportedJsonValue(accessorObj), /UNSUPPORTED_ACCESSOR_PROPERTY/);
  assert.throws(() => assertSupportedJsonValue({ [Symbol('s')]: 1 }), /UNSUPPORTED_SYMBOL_PROPERTY/);
  const nonEnumEnv = { ...validEnv };
  Object.defineProperty(nonEnumEnv, 'hidden', { value: 1, enumerable: false });
  assert.equal(verifyStateEnvelope({ envelope: nonEnumEnv, stateAuthKey: KEY }).reason, 'UNDECLARED_ENVELOPE_FIELD');

  console.log(JSON.stringify({ ok: true, milestone: '4.3-E-boundary', fixturesPassed: 8 }, null, 2));
} finally {
  fs.rmSync(d, { recursive: true, force: true });
}
