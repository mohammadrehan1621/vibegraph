import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AuthoritativeGovernanceEngine } from './authoritative-core.mjs';
import {
  collectOperationalEvidence,
  generateEvidenceZip,
  generateSha256Manifest,
  verifyEvidencePackage,
  verifyEvidenceZip,
} from './evidence-pipeline.mjs';
import {
  createCorrespondenceRecord,
  evaluateCorrespondenceSet,
} from './semantic-correspondence.mjs';
import { evaluateVerificationCoverage } from './verification-coverage.mjs';
import { signStateEnvelope, verifyStateEnvelope, canonicalize } from './authenticated-state.mjs';
import {
  commitTrustedCheckpoint,
  recoverTrustedCheckpoint,
  evaluateRecoveryEligibility,
  computeEnvelopeDigest,
  readJsonStrict,
} from './trusted-recovery.mjs';
import {
  validateOperatorPublicKey,
  createAuthorizationChallenge,
  consumeChallengeAndAuthorize,
  evaluateAuthorizationValidity,
} from './independent-authority.mjs';
import {
  validateRecursiveIsolation,
  computeCandidateManifestDigest,
  createRecursiveTaskSpec,
  evaluateRecursivePromotion,
} from './recursive-governance.mjs';

const AUTH_RESTORE_TOKEN = Symbol('AUTH_RESTORE_TOKEN');

export class OperationalGovernanceService {
  constructor(opts = {}) {
    this.opts = {
      ...opts,
      approvedScripts: opts.approvedScripts instanceof Set ? opts.approvedScripts : (opts.approvedScripts ? new Set(opts.approvedScripts.map((p) => path.resolve(p))) : null),
    };
    this.engine = new AuthoritativeGovernanceEngine(this.opts);
    this.executionReceipts = [];
    this.lastPackage = null;
    this.semanticCorrespondences = [];
    this.semanticPolicy = { requireSemanticCorrespondence: Boolean(this.opts.requireSemanticCorrespondence) };
    this.verificationObligations = [];
    this.optionalCoverageCategories = [];
    this.coveragePolicy = { requireVerificationCoverage: Boolean(this.opts.requireVerificationCoverage) };
    this.stateAuthKey = typeof opts.stateAuthKey === 'string' && opts.stateAuthKey.length > 0 ? opts.stateAuthKey : null;
    this.authPolicy = { requireAuthenticatedState: Boolean(opts.requireAuthenticatedState) };
    this.recoveryPolicy = { requireTrustedRecovery: Boolean(opts.requireTrustedRecovery) };
    this.anchorPath = opts.anchorPath || (opts.unifiedStatePath ? `${opts.unifiedStatePath}.anchor.json` : null);
    this.checkpointPath = opts.checkpointPath || (opts.unifiedStatePath ? `${opts.unifiedStatePath}.checkpoint.json` : null);
    this.authSequence = 0;
    this.lastAuthenticatedEnvelope = null;
    this.operatorPublicKeyPem = typeof opts.operatorPublicKeyPem === 'string' && opts.operatorPublicKeyPem.trim().length > 0 ? opts.operatorPublicKeyPem : null;
    this.independentAuthorityPolicy = { requireIndependentAuthority: Boolean(opts.requireIndependentAuthority) };
    this.pendingChallenges = new Map();
    this.consumedNonces = new Set();
    this.usedReceiptIds = new Set();
    this.revokedReceiptIds = new Set();
    this.independentAuthorizations = [];
    this.clockFn = typeof opts.clockFn === 'function' ? opts.clockFn : () => Date.now();
    this.recursiveGovernancePolicy = { requireRecursiveGovernance: Boolean(opts.requireRecursiveGovernance) };
    this.recursiveTaskSpec = null;
    this.recursiveVerification = null;
    this.recursiveCandidateRoot = null;
    this.recursiveRelativeFiles = [];
    this.recursiveIsolation = null;
  }

  registerApprovedScript(scriptPath) {
    if (!this.opts.approvedScripts) this.opts.approvedScripts = new Set();
    this.opts.approvedScripts.add(path.resolve(scriptPath));
  }

  getStatus() {
    const s = this.engine.core.state;
    if (!s) return { initialized: false };
    return {
      initialized: true,
      projectId: s.projectId,
      sessionId: s.sessionId,
      conversationId: s.conversationId,
      revision: s.revision,
      contractId: s.contractId,
      lifecyclePhase: s.lifecyclePhase,
      requirements: s.requirements,
      authorizations: s.authorizations,
      acceptanceDefinitions: s.acceptanceDefinitions,
      acceptanceEvidence: s.acceptanceEvidence,
      completionDecision: s.completionDecision,
      historicalLineage: s.historicalLineage,
      compiledContractsCount: this.engine.compiledContracts.length,
      actualVerifiedComplete: false
    };
  }

  initializeProject(params) {
    return this.engine.initializeProject(params);
  }

  defineRequirement(params) {
    return this.engine.core.defineRequirement(params);
  }

  confirmNode(params) {
    return this.engine.confirmNode(params);
  }

  compileAndBind(params) {
    return this.engine.compileAndBind(params);
  }

  authorizeWork(params) {
    if (this.independentAuthorityPolicy.requireIndependentAuthority) {
      throw new Error('INDEPENDENT_AUTHORITY_REQUIRED');
    }
    return this.engine.core.authorizeWork(params);
  }

  registerRecursiveTask({
    taskId,
    intent,
    requirements,
    governingRef,
    candidateRoot,
    candidateCommit = null,
    relativeFiles = [],
    frozenCriteriaDigest,
    requiredRegressionSuites = [],
  }) {
    const statePaths = [
      this.opts.unifiedStatePath,
      this.opts.authorityStatePath,
      this.anchorPath,
      this.checkpointPath,
    ].filter(Boolean);
    const approvedScripts = this.opts.approvedScripts ? [...this.opts.approvedScripts] : [];
    const isolation = validateRecursiveIsolation({
      governingReferenceRoot: governingRef?.root,
      candidateWorkspaceRoot: candidateRoot,
      statePaths,
      approvedScripts,
    });
    if (!isolation.ok) {
      throw new Error(`RECURSIVE_ISOLATION_REJECTED:${isolation.reason}`);
    }
    const manifestDigest = computeCandidateManifestDigest(candidateRoot, relativeFiles);
    const taskSpec = createRecursiveTaskSpec({
      taskId,
      intent,
      requirements,
      governingRef,
      candidateRef: { commit: candidateCommit, manifestDigest },
      frozenCriteriaDigest,
      requiredRegressionSuites,
    });
    this.recursiveIsolation = isolation;
    this.recursiveCandidateRoot = path.resolve(candidateRoot);
    this.recursiveRelativeFiles = [...relativeFiles];
    this.recursiveTaskSpec = taskSpec;
    this.recursiveVerification = null;
    return taskSpec;
  }

  recordRecursiveVerification({ source, governingCommit, suiteResults }) {
    if (!this.recursiveTaskSpec) {
      throw new Error('RECURSIVE_TASK_NOT_REGISTERED');
    }
    const entry = {
      source,
      governingCommit,
      suiteResults: suiteResults || {},
      recordedAt: new Date(this.clockFn()).toISOString(),
    };
    this.recursiveVerification = entry;
    return entry;
  }

  getRecursiveGovernanceStatus({ actualFrozenCriteriaDigest = null } = {}) {
    if (!this.recursiveTaskSpec) {
      return {
        eligible: false,
        reason: 'RECURSIVE_TASK_NOT_REGISTERED',
        requireRecursiveGovernance: this.recursiveGovernancePolicy.requireRecursiveGovernance,
        actualPromoted: false,
      };
    }
    let actualCandidateManifestDigest;
    try {
      actualCandidateManifestDigest = computeCandidateManifestDigest(
        this.recursiveCandidateRoot,
        this.recursiveRelativeFiles
      );
    } catch (err) {
      return {
        eligible: false,
        reason: err.message,
        requireRecursiveGovernance: this.recursiveGovernancePolicy.requireRecursiveGovernance,
        actualPromoted: false,
      };
    }
    const indAuth = this.independentAuthorityPolicy.requireIndependentAuthority
      ? this.getIndependentAuthorityStatus()
      : { ok: false, reason: 'INDEPENDENT_AUTHORITY_NOT_CONFIGURED' };
    const promo = evaluateRecursivePromotion({
      taskSpec: this.recursiveTaskSpec,
      actualFrozenCriteriaDigest: actualFrozenCriteriaDigest ?? this.recursiveTaskSpec.frozenCriteriaDigest,
      actualCandidateManifestDigest,
      governingVerification: this.recursiveVerification,
      independentAuthValid: indAuth.ok === true,
    });
    return {
      ...promo,
      requireRecursiveGovernance: this.recursiveGovernancePolicy.requireRecursiveGovernance,
      actualPromoted: false,
      independentAuthorityStatus: indAuth.reason,
      governingCommit: this.recursiveTaskSpec.governingRef.commit,
      candidateManifestDigest: actualCandidateManifestDigest,
      intentType: this.recursiveTaskSpec.intentType,
    };
  }

  _getAuthorizationPolicies() {
    return {
      requireSemanticCorrespondence: this.semanticPolicy.requireSemanticCorrespondence,
      requireVerificationCoverage: this.coveragePolicy.requireVerificationCoverage,
      requireAuthenticatedState: this.authPolicy.requireAuthenticatedState,
      requireTrustedRecovery: this.recoveryPolicy.requireTrustedRecovery,
      requireIndependentAuthority: this.independentAuthorityPolicy.requireIndependentAuthority,
    };
  }

  requestAuthorizationChallenge({ action = 'AUTHORIZE_WORK', scope = 'GOVERNED_WORK', ttlMs = 300000 } = {}) {
    const st = this.getStatus();
    if (!st.initialized) throw new Error('PROJECT_NOT_INITIALIZED');
    if (!st.contractId) throw new Error('CONTRACT_REQUIRED_BEFORE_AUTHORIZATION');
    const challenge = createAuthorizationChallenge({
      projectId: st.projectId,
      revision: st.revision,
      contractId: st.contractId,
      action,
      scope,
      policies: this._getAuthorizationPolicies(),
      ttlMs,
      nowMs: this.clockFn(),
    });
    this.pendingChallenges.set(challenge.challengeNonce, challenge);
    return challenge;
  }

  submitIndependentAuthorization({ receipt } = {}) {
    const st = this.getStatus();
    if (!st.initialized) return { ok: false, reason: 'PROJECT_NOT_INITIALIZED' };
    if (!st.contractId) return { ok: false, reason: 'CONTRACT_REQUIRED_BEFORE_AUTHORIZATION' };
    const keyCheck = validateOperatorPublicKey(this.operatorPublicKeyPem);
    if (!keyCheck.ok) return keyCheck;
    const nonce = receipt?.challengeNonce;
    const challenge = typeof nonce === 'string' ? this.pendingChallenges.get(nonce) : null;
    if (!challenge) return { ok: false, reason: 'UNKNOWN_CHALLENGE' };
    const expectedContext = {
      projectId: st.projectId,
      revision: st.revision,
      contractId: st.contractId,
      action: challenge.action,
      scope: challenge.scope,
      policies: this._getAuthorizationPolicies(),
    };
    const res = consumeChallengeAndAuthorize({
      receipt,
      challenge,
      operatorPublicKeyPem: this.operatorPublicKeyPem,
      expectedContext,
      consumedNonces: this.consumedNonces,
      usedReceiptIds: this.usedReceiptIds,
      revokedReceiptIds: this.revokedReceiptIds,
      nowMs: this.clockFn(),
    });
    if (!res.ok) return res;
    this.pendingChallenges.delete(challenge.challengeNonce);
    this.independentAuthorizations.push(res.authorization);
    this.engine.core.state.authorizations.push({
      operatorId: `ed25519:${res.authorization.operatorKeyFingerprint.slice(0, 16)}`,
      receiptId: res.authorization.receiptId,
      scope: res.authorization.scope,
      action: res.authorization.action,
      mode: 'INDEPENDENT_KEY_SIGNED',
      revision: res.authorization.revision,
      contractId: res.authorization.contractId,
      valid: true,
      authorizedAt: new Date(res.authorization.issuedAt).toISOString(),
    });
    this.engine.core.state.lifecyclePhase = 'AUTHORIZED';
    this.engine.core.save();
    return {
      ok: true,
      receiptId: res.authorization.receiptId,
      operatorKeyFingerprint: res.authorization.operatorKeyFingerprint,
      revision: res.authorization.revision,
      contractId: res.authorization.contractId,
      scope: res.authorization.scope,
      expiresAt: res.authorization.expiresAt,
    };
  }

  revokeIndependentAuthorization({ receiptId } = {}) {
    if (typeof receiptId !== 'string' || receiptId.trim().length === 0) {
      throw new Error('INVALID_RECEIPT_ID');
    }
    this.revokedReceiptIds.add(receiptId);
    for (const auth of this.independentAuthorizations) {
      if (auth.receiptId === receiptId) auth.valid = false;
    }
    if (this.engine.core.state?.authorizations) {
      for (const a of this.engine.core.state.authorizations) {
        if (a.receiptId === receiptId) a.valid = false;
      }
      this.engine.core.save();
    }
    return { ok: true, revoked: true, receiptId };
  }

  getIndependentAuthorityStatus({ action = 'AUTHORIZE_WORK', scope = null } = {}) {
    const st = this.getStatus();
    const keyCheck = this.operatorPublicKeyPem ? validateOperatorPublicKey(this.operatorPublicKeyPem) : { ok: false, reason: 'MISSING_OPERATOR_PUBLIC_KEY' };
    const base = {
      requireIndependentAuthority: this.independentAuthorityPolicy.requireIndependentAuthority,
      hasPublicKey: keyCheck.ok,
      operatorKeyFingerprint: keyCheck.ok ? keyCheck.fingerprint : null,
      pendingChallengesCount: this.pendingChallenges.size,
      consumedNoncesCount: this.consumedNonces.size,
      usedReceiptIdsCount: this.usedReceiptIds.size,
      revokedReceiptIdsCount: this.revokedReceiptIds.size,
      requestedAction: action,
      requestedScope: scope,
      projectId: st.initialized ? st.projectId : null,
      revision: st.initialized ? st.revision : null,
      contractId: st.initialized ? (st.contractId || null) : null,
    };
    if (!st.initialized) return { ok: false, reason: 'PROJECT_NOT_INITIALIZED', ...base };
    if (!keyCheck.ok) return { ok: false, reason: keyCheck.reason, ...base };
    const revAuths = [...this.independentAuthorizations].reverse().filter(
      (a) => a.revision === st.revision && a.contractId === st.contractId && a.projectId === st.projectId
    );
    const latest = revAuths.find((a) => a.action === action && (scope === null || a.scope === scope)) || revAuths[0];
    if (!latest) return { ok: false, reason: 'INDEPENDENT_AUTHORIZATION_REQUIRED', ...base };
    if (latest.action !== action) return { ok: false, reason: 'ACTION_MISMATCH', activeReceiptId: latest.receiptId, ...base };
    if (scope !== null && latest.scope !== scope) return { ok: false, reason: 'SCOPE_MISMATCH', activeReceiptId: latest.receiptId, ...base };
    if (this.revokedReceiptIds.has(latest.receiptId)) {
      return { ok: false, reason: 'AUTHORIZATION_REVOKED', activeReceiptId: latest.receiptId, ...base };
    }
    const expectedContext = {
      projectId: st.projectId,
      revision: st.revision,
      contractId: st.contractId,
      action: latest.action,
      scope: latest.scope,
      policies: this._getAuthorizationPolicies(),
    };
    const v = evaluateAuthorizationValidity({
      authRecord: latest,
      operatorPublicKeyPem: this.operatorPublicKeyPem,
      expectedContext,
      revokedReceiptIds: this.revokedReceiptIds,
      nowMs: this.clockFn(),
    });
    if (!v.ok) return { ok: false, reason: v.reason, activeReceiptId: latest.receiptId, ...base };
    return { ok: true, reason: 'INDEPENDENT_AUTHORIZATION_VALID', activeReceiptId: latest.receiptId, activeAction: latest.action, activeScope: latest.scope, expiresAt: latest.expiresAt, ...base };
  }

  defineAcceptanceConditions(conditions) {
    return this.engine.core.defineAcceptanceConditions(conditions);
  }

  executeAndRecordLocalAcceptance(params) {
    if (!params || typeof params.scriptPath !== 'string' || !params.scriptPath.trim()) {
      throw new Error('INVALID_ACCEPTANCE_PARAMS: scriptPath is required');
    }
    const resolved = path.resolve(params.scriptPath);
    if (!this.opts.approvedScripts || !this.opts.approvedScripts.has(resolved)) {
      throw new Error(`UNAPPROVED_ACCEPTANCE_SCRIPT: ${resolved}`);
    }
    const startedAt = new Date().toISOString();
    const t0 = Date.now();
    const result = this.engine.executeAndRecordLocalAcceptance(params);
    const finishedAt = new Date().toISOString();
    const status = this.getStatus();
    const exported = this.exportIntegratedRecord();
    const compiled = Array.isArray(exported?.compiledContracts) ? exported.compiledContracts : [];
    const activeContract = compiled.find((c) => c.unifiedRevision === status.revision) || null;
    const latest = (this.engine?.core?.state?.acceptanceEvidence || []).at(-1) || {};
    const execData = result?.execution || {};
    this.executionReceipts.push({
      executionId: crypto.randomUUID(),
      projectId: status.projectId,
      contractId: status.contractId || null,
      contractHash: activeContract?.contractHash || null,
      revision: status.revision,
      conditionId: params.conditionId || 'DEFAULT',
      scriptPath: resolved,
      scriptSha256: execData.scriptSha256 || crypto.createHash('sha256').update(fs.readFileSync(resolved)).digest('hex'),
      startedAt: execData.startedAt || startedAt,
      finishedAt: execData.finishedAt || finishedAt,
      durationMs: execData.durationMs ?? (Date.now() - t0),
      passed: Boolean(execData.passed ?? latest.passed),
      exitCode: execData.exitCode ?? latest.exitCode ?? (latest.passed ? 0 : 1),
      stdout: execData.stdout ?? '',
      stderr: execData.stderr ?? '',
    });
    return result;
  }

  reviseRequirement(params) {
    const out = this.engine.reviseRequirement(params);
    for (const c of this.semanticCorrespondences) {
      if (c.requirementId === params.unifiedReqId) {
        c.status = 'STALE';
      }
    }
    return out;
  }

  recordSemanticCorrespondence(entry) {
    const st = this.getStatus();
    const coreState = this.engine?.core?.state || {};
    const hasReq = (coreState.requirements || []).some((r) => r.id === entry.requirementId);
    const hasCond = (coreState.acceptanceDefinitions || []).some((c) => c.id === entry.conditionId);
    if (!st.initialized || entry.projectId !== st.projectId || entry.contractId !== st.contractId || !hasReq || !hasCond) {
      throw new Error('UNRESOLVED_AUTHORITATIVE_REFERENCE');
    }
    const rec = createCorrespondenceRecord(entry);
    this.semanticCorrespondences.push(rec);
    return rec;
  }

  getSemanticCorrespondenceStatus() {
    const st = this.getStatus();
    const reqIds = (this.engine?.core?.state?.requirements || []).map((r) => r.id);
    return evaluateCorrespondenceSet(this.semanticCorrespondences, st.revision ?? 0, reqIds);
  }

  defineVerificationObligations(obligations, optionalCategories = []) {
    if (!Array.isArray(obligations)) throw new Error('INVALID_VERIFICATION_OBLIGATIONS');
    this.verificationObligations = [...obligations];
    this.optionalCoverageCategories = [...optionalCategories];
    return { count: this.verificationObligations.length };
  }

  getVerificationCoverageStatus() {
    const st = this.getStatus();
    const coreState = this.engine?.core?.state || {};
    const activeReqs = (coreState.requirements || []).map((r) => r.id);
    const declaredReqs = new Set(this.verificationObligations.filter((o) => o && o.mandatory !== false).map((o) => o.requirementId));
    const missingRequirements = activeReqs.filter((id) => !declaredReqs.has(id));
    if (this.verificationObligations.length > 0 && missingRequirements.length > 0) {
      return { ok: false, reason: 'INCOMPLETE_MANDATORY_DECLARATION', missingRequirements, covered: [], uncovered: [] };
    }
    const condToReq = new Map((coreState.acceptanceDefinitions || []).map((c) => [c.id, c.requirementId]));
    const mappedReceipts = this.executionReceipts.map((r) => ({
      ...r,
      requirementId: r.requirementId || condToReq.get(r.conditionId),
      category: r.category || r.conditionId,
    }));
    return evaluateVerificationCoverage({
      obligations: this.verificationObligations,
      receipts: mappedReceipts,
      activeRevision: st.revision ?? 0,
      optionalCategories: this.optionalCoverageCategories,
    });
  }

  completeProject({ requireSemanticCorrespondence = false, requireVerificationCoverage = false, requireAuthenticatedState = false, requireIndependentAuthority = false, requireRecursiveGovernance = false, requiredAction = 'AUTHORIZE_WORK', requiredScope = null, envelope = null } = {}) {
    if (!this.engine.core.state) {
      return { completed: false, reason: 'PROJECT_NOT_INITIALIZED' };
    }
    if (this.recursiveGovernancePolicy.requireRecursiveGovernance || requireRecursiveGovernance) {
      const recGov = this.getRecursiveGovernanceStatus();
      if (!recGov.eligible) {
        return { completed: false, reason: recGov.reason };
      }
    }
    if (this.independentAuthorityPolicy.requireIndependentAuthority || requireIndependentAuthority) {
      const ind = this.getIndependentAuthorityStatus({ action: requiredAction, scope: requiredScope });
      if (!ind.ok) {
        return { completed: false, reason: ind.reason };
      }
    }
    if (this.authPolicy.requireAuthenticatedState || requireAuthenticatedState) {
      if (!this.stateAuthKey) {
        return { completed: false, reason: 'MISSING_STATE_AUTH_KEY' };
      }
      const authStatus = this.getAuthenticatedStateStatus({ envelope });
      if (!authStatus.ok) {
        return { completed: false, reason: authStatus.reason };
      }
    }
    if (this.semanticPolicy.requireSemanticCorrespondence || requireSemanticCorrespondence) {
      const sem = this.getSemanticCorrespondenceStatus();
      if (!sem.ok) {
        return { completed: false, reason: 'SEMANTIC_CORRESPONDENCE_UNQUALIFIED', detail: sem };
      }
    }
    if (this.coveragePolicy.requireVerificationCoverage || requireVerificationCoverage) {
      const cov = this.getVerificationCoverageStatus();
      if (!cov.ok) {
        return { completed: false, reason: 'VERIFICATION_COVERAGE_UNQUALIFIED', detail: cov };
      }
    }
    return this.engine.core.completeProject();
  }

  getAuthenticatedStateStatus({ envelope = null } = {}) {
    const st = this.getStatus();
    if (!st.initialized) return { ok: false, reason: 'PROJECT_NOT_INITIALIZED', hasEnvelope: false };
    if (!this.stateAuthKey) return { ok: false, reason: 'MISSING_STATE_AUTH_KEY', hasEnvelope: false };
    const target = envelope || this.lastAuthenticatedEnvelope;
    if (!target) return { ok: false, reason: 'AUTHENTICATED_STATE_REQUIRED', hasEnvelope: false };
    const v = verifyStateEnvelope({
      envelope: target,
      stateAuthKey: this.stateAuthKey,
      expectedProjectId: st.projectId,
    });
    if (!v.ok) return { ok: false, reason: v.reason, hasEnvelope: true };
    if (target.revision !== st.revision) {
      return { ok: false, reason: 'AUTHENTICATED_STATE_REVISION_MISMATCH', hasEnvelope: true, envelopeRevision: target.revision, currentRevision: st.revision };
    }
    if (canonicalize(target.payload) !== canonicalize(this.exportIntegratedRecord())) {
      return { ok: false, reason: 'AUTHENTICATED_STATE_PAYLOAD_MISMATCH', hasEnvelope: true };
    }
    return {
      ok: true,
      reason: 'AUTHENTICATED_STATE_VERIFIED',
      hasEnvelope: true,
      projectId: target.projectId,
      revision: target.revision,
      sequence: target.sequence,
    };
  }

  exportAuthenticatedRecord() {
    const st = this.getStatus();
    if (!st.initialized) throw new Error('PROJECT_NOT_INITIALIZED');
    if (!this.stateAuthKey) throw new Error('MISSING_STATE_AUTH_KEY');
    this.authSequence += 1;
    const payload = JSON.parse(JSON.stringify(this.exportIntegratedRecord()));
    const env = signStateEnvelope({
      projectId: st.projectId,
      revision: st.revision,
      sequence: this.authSequence,
      payload,
      stateAuthKey: this.stateAuthKey,
    });
    this.lastAuthenticatedEnvelope = env;
    return env;
  }

  restoreAuthenticatedRecord({ unifiedStatePath, authorityStatePath, envelope }) {
    if (!this.stateAuthKey) {
      throw new Error('AUTHENTICATED_RESTORE_REJECTED:MISSING_STATE_AUTH_KEY');
    }
    const st = this.getStatus();
    const v = verifyStateEnvelope({
      envelope,
      stateAuthKey: this.stateAuthKey,
      expectedProjectId: st.initialized ? st.projectId : null,
    });
    if (!v.ok) {
      throw new Error(`AUTHENTICATED_RESTORE_REJECTED:${v.reason}`);
    }
    const effectiveRequireTrustedRecovery = Boolean(
      this.recoveryPolicy.requireTrustedRecovery || envelope.payload?.recoveryPolicy?.requireTrustedRecovery
    );
    if (effectiveRequireTrustedRecovery) {
      if (!this.anchorPath || !this.checkpointPath) {
        throw new Error('TRUSTED_RECOVERY_REJECTED:MISSING_RECOVERY_PATHS');
      }
      const rec = recoverTrustedCheckpoint({
        anchorPath: this.anchorPath,
        checkpointPath: this.checkpointPath,
        stateAuthKey: this.stateAuthKey,
        expectedProjectId: st.initialized ? st.projectId : null,
      });
      if (!rec.recovered) {
        throw new Error(`TRUSTED_RECOVERY_REJECTED:${rec.reason}`);
      }
      if (computeEnvelopeDigest(envelope) !== rec.envelopeDigest) {
        throw new Error('TRUSTED_RECOVERY_REJECTED:NOT_COMMITTED_CHECKPOINT');
      }
    }
    if (this.authPolicy.requireAuthenticatedState && envelope.payload?.authPolicy?.requireAuthenticatedState === false) {
      throw new Error('AUTH_POLICY_DOWNGRADE_REJECTED');
    }
    if (this.semanticPolicy.requireSemanticCorrespondence && envelope.payload?.semanticPolicy?.requireSemanticCorrespondence === false) {
      throw new Error('SEMANTIC_POLICY_DOWNGRADE_REJECTED');
    }
    if (this.coveragePolicy.requireVerificationCoverage && envelope.payload?.coveragePolicy?.requireVerificationCoverage === false) {
      throw new Error('COVERAGE_POLICY_DOWNGRADE_REJECTED');
    }
    if (this.recoveryPolicy.requireTrustedRecovery && envelope.payload?.recoveryPolicy?.requireTrustedRecovery === false) {
      throw new Error('RECOVERY_POLICY_DOWNGRADE_REJECTED');
    }
    if (this.independentAuthorityPolicy.requireIndependentAuthority && envelope.payload?.independentAuthorityPolicy?.requireIndependentAuthority === false) {
      throw new Error('INDEPENDENT_AUTHORITY_POLICY_DOWNGRADE_REJECTED');
    }
    if (this.recursiveGovernancePolicy.requireRecursiveGovernance && envelope.payload?.recursiveGovernancePolicy?.requireRecursiveGovernance === false) {
      throw new Error('RECURSIVE_POLICY_DOWNGRADE_REJECTED');
    }
    const res = this.restoreIntegratedRecord({
      unifiedStatePath,
      authorityStatePath,
      exportedRecord: envelope.payload,
      _authToken: AUTH_RESTORE_TOKEN,
    });
    this.lastAuthenticatedEnvelope = envelope;
    if (Number.isSafeInteger(envelope.sequence) && envelope.sequence > this.authSequence) {
      this.authSequence = envelope.sequence;
    }
    return res;
  }

  getTrustedRecoveryStatus() {
    if (!this.anchorPath || !this.checkpointPath) {
      return { ok: false, reason: 'MISSING_RECOVERY_PATHS', requireTrustedRecovery: this.recoveryPolicy.requireTrustedRecovery };
    }
    if (!this.stateAuthKey) {
      return { ok: false, reason: 'MISSING_STATE_AUTH_KEY', requireTrustedRecovery: this.recoveryPolicy.requireTrustedRecovery };
    }
    const st = this.getStatus();
    const rec = recoverTrustedCheckpoint({
      anchorPath: this.anchorPath,
      checkpointPath: this.checkpointPath,
      stateAuthKey: this.stateAuthKey,
      expectedProjectId: st.initialized ? st.projectId : null,
    });
    if (!rec.recovered) {
      return { ok: false, reason: rec.reason, requireTrustedRecovery: this.recoveryPolicy.requireTrustedRecovery };
    }
    return {
      ok: true,
      status: rec.status,
      projectId: rec.anchor.projectId,
      committedRevision: rec.anchor.revision,
      committedSequence: rec.anchor.sequence,
      envelopeDigest: rec.envelopeDigest,
      requireTrustedRecovery: this.recoveryPolicy.requireTrustedRecovery,
    };
  }

  commitTrustedCheckpoint({ allowFirstInitialization = false, writeFn } = {}) {
    if (!this.anchorPath || !this.checkpointPath) {
      throw new Error('MISSING_RECOVERY_PATHS');
    }
    const envelope = this.exportAuthenticatedRecord();
    const res = commitTrustedCheckpoint({
      envelope,
      anchorPath: this.anchorPath,
      checkpointPath: this.checkpointPath,
      stateAuthKey: this.stateAuthKey,
      expectedProjectId: this.getStatus().projectId,
      allowFirstInitialization,
      ...(writeFn ? { writeFn } : {}),
    });
    return res;
  }

  recoverFromTrustedCheckpoint({ unifiedStatePath = this.opts.unifiedStatePath, authorityStatePath = this.opts.authorityStatePath } = {}) {
    if (!this.anchorPath || !this.checkpointPath) {
      throw new Error('MISSING_RECOVERY_PATHS');
    }
    const rec = recoverTrustedCheckpoint({
      anchorPath: this.anchorPath,
      checkpointPath: this.checkpointPath,
      stateAuthKey: this.stateAuthKey,
    });
    if (!rec.recovered) {
      throw new Error(`TRUSTED_RECOVERY_REJECTED:${rec.reason}`);
    }
    return this.restoreAuthenticatedRecord({
      unifiedStatePath,
      authorityStatePath,
      envelope: rec.envelope,
    });
  }

  exportIntegratedRecord() {
    const rec = this.engine.exportIntegratedRecord();
    return {
      ...rec,
      executionReceipts: this.executionReceipts,
      semanticCorrespondences: this.semanticCorrespondences,
      semanticPolicy: this.semanticPolicy,
      verificationObligations: this.verificationObligations,
      optionalCoverageCategories: this.optionalCoverageCategories,
      coveragePolicy: this.coveragePolicy,
      authPolicy: this.authPolicy,
      recoveryPolicy: this.recoveryPolicy,
      independentAuthorityPolicy: this.independentAuthorityPolicy,
      pendingChallenges: [...this.pendingChallenges.entries()],
      consumedNonces: [...this.consumedNonces],
      usedReceiptIds: [...this.usedReceiptIds],
      revokedReceiptIds: [...this.revokedReceiptIds],
      independentAuthorizations: this.independentAuthorizations,
      recursiveGovernancePolicy: this.recursiveGovernancePolicy,
      recursiveTaskSpec: this.recursiveTaskSpec,
      recursiveVerification: this.recursiveVerification,
      recursiveCandidateRoot: this.recursiveCandidateRoot,
      recursiveRelativeFiles: this.recursiveRelativeFiles,
    };
  }

  getEvidenceStatus() {
    const s = this.engine.core.state;
    if (!s) return { initialized: false, acceptanceCount: 0, receiptCount: 0, lastPackage: null };
    return {
      initialized: true,
      projectId: s.projectId,
      revision: s.revision,
      contractId: s.contractId || null,
      acceptanceCount: (s.acceptanceEvidence || []).length,
      receiptCount: this.executionReceipts.length,
      lastPackage: this.lastPackage,
    };
  }

  packageEvidence(outputDir, zipPath = `${outputDir}.zip`) {
    const collected = collectOperationalEvidence(this, outputDir);
    const manifest = generateSha256Manifest(outputDir);
    const verification = verifyEvidencePackage(outputDir, collected.revision);
    const zip = generateEvidenceZip(outputDir, zipPath);
    const zipVerification = verifyEvidenceZip(zipPath, collected.revision);
    this.lastPackage = { ...zip, revision: collected.revision, verified: zipVerification.ok };
    return { collected, manifest, verification, zip, zipVerification };
  }

  verifyPackagedEvidence(outputDir, expectedRevision = null) {
    return verifyEvidencePackage(outputDir, expectedRevision);
  }

  restoreIntegratedRecord({ unifiedStatePath, authorityStatePath, exportedRecord, _authToken = null }) {
    if (this.authPolicy.requireAuthenticatedState && _authToken !== AUTH_RESTORE_TOKEN) {
      throw new Error('AUTHENTICATED_RESTORATION_REQUIRED');
    }
    if (this.recoveryPolicy.requireTrustedRecovery && _authToken !== AUTH_RESTORE_TOKEN) {
      throw new Error('TRUSTED_RECOVERY_REQUIRED');
    }
    this.engine = AuthoritativeGovernanceEngine.restoreIntegratedRecord({
      unifiedStatePath,
      authorityStatePath,
      operatorSecret: this.opts.operatorSecret,
      expectedOperatorId: this.opts.expectedOperatorId,
      exportedRecord
    });
    if (Array.isArray(exportedRecord?.executionReceipts)) { this.executionReceipts = [...exportedRecord.executionReceipts]; }
    if (Array.isArray(exportedRecord?.semanticCorrespondences)) { this.semanticCorrespondences = [...exportedRecord.semanticCorrespondences]; }
    if (exportedRecord?.semanticPolicy) { this.semanticPolicy = { ...exportedRecord.semanticPolicy }; }
    if (Array.isArray(exportedRecord?.verificationObligations)) { this.verificationObligations = [...exportedRecord.verificationObligations]; }
    if (Array.isArray(exportedRecord?.optionalCoverageCategories)) { this.optionalCoverageCategories = [...exportedRecord.optionalCoverageCategories]; }
    if (exportedRecord?.coveragePolicy) { this.coveragePolicy = { ...this.coveragePolicy, ...exportedRecord.coveragePolicy, requireVerificationCoverage: Boolean(this.coveragePolicy.requireVerificationCoverage || exportedRecord.coveragePolicy.requireVerificationCoverage) }; }
    if (exportedRecord?.authPolicy) { this.authPolicy = { ...this.authPolicy, ...exportedRecord.authPolicy, requireAuthenticatedState: Boolean(this.authPolicy.requireAuthenticatedState || exportedRecord.authPolicy.requireAuthenticatedState) }; }
    if (exportedRecord?.recoveryPolicy) { this.recoveryPolicy = { ...this.recoveryPolicy, ...exportedRecord.recoveryPolicy, requireTrustedRecovery: Boolean(this.recoveryPolicy.requireTrustedRecovery || exportedRecord.recoveryPolicy.requireTrustedRecovery) }; }
    if (exportedRecord?.independentAuthorityPolicy) { this.independentAuthorityPolicy = { ...this.independentAuthorityPolicy, ...exportedRecord.independentAuthorityPolicy, requireIndependentAuthority: Boolean(this.independentAuthorityPolicy.requireIndependentAuthority || exportedRecord.independentAuthorityPolicy.requireIndependentAuthority) }; }
    if (Array.isArray(exportedRecord?.pendingChallenges)) { this.pendingChallenges = new Map(exportedRecord.pendingChallenges); }
    if (Array.isArray(exportedRecord?.consumedNonces)) { this.consumedNonces = new Set(exportedRecord.consumedNonces); }
    if (Array.isArray(exportedRecord?.usedReceiptIds)) { this.usedReceiptIds = new Set(exportedRecord.usedReceiptIds); }
    if (Array.isArray(exportedRecord?.revokedReceiptIds)) { this.revokedReceiptIds = new Set(exportedRecord.revokedReceiptIds); }
    if (Array.isArray(exportedRecord?.independentAuthorizations)) { this.independentAuthorizations = [...exportedRecord.independentAuthorizations]; }
    if (exportedRecord?.recursiveGovernancePolicy) { this.recursiveGovernancePolicy = { ...this.recursiveGovernancePolicy, ...exportedRecord.recursiveGovernancePolicy, requireRecursiveGovernance: Boolean(this.recursiveGovernancePolicy.requireRecursiveGovernance || exportedRecord.recursiveGovernancePolicy.requireRecursiveGovernance) }; }
    if (exportedRecord?.recursiveTaskSpec !== undefined) { this.recursiveTaskSpec = exportedRecord.recursiveTaskSpec; }
    if (exportedRecord?.recursiveVerification !== undefined) { this.recursiveVerification = exportedRecord.recursiveVerification; }
    if (exportedRecord?.recursiveCandidateRoot !== undefined) { this.recursiveCandidateRoot = exportedRecord.recursiveCandidateRoot; }
    if (Array.isArray(exportedRecord?.recursiveRelativeFiles)) { this.recursiveRelativeFiles = [...exportedRecord.recursiveRelativeFiles]; }
    return this.getStatus();
  }
}
