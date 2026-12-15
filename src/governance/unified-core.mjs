import fs from 'node:fs';
import path from 'node:path';
import { createInitialUnifiedState, UNIFIED_SCHEMA_VERSION } from './state-schema.mjs';

export class UnifiedGovernanceCore {
  constructor(stateFilePath) {
    if (!stateFilePath) throw new Error('STATE_FILE_PATH_REQUIRED');
    this.stateFilePath = path.resolve(stateFilePath);
    this.state = null;
  }

  save() {
    if (!this.state) throw new Error('NO_STATE_TO_SAVE');
    this.state.persistenceMetadata.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(this.stateFilePath), { recursive: true });
    const tmp = `${this.stateFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.stateFilePath);
  }

  load() {
    if (!fs.existsSync(this.stateFilePath)) throw new Error('STATE_FILE_NOT_FOUND');
    const parsed = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf8'));
    if (parsed.schemaVersion !== UNIFIED_SCHEMA_VERSION) throw new Error('UNSUPPORTED_SCHEMA_VERSION');
    this.state = parsed;
    return this.state;
  }

  registerProject(params) {
    this.state = createInitialUnifiedState(params);
    this.save();
    return this.state;
  }

  defineRequirement({ id, title, spec, dependsOn = [] }) {
    if (!id || !title || !spec) throw new Error('INVALID_REQUIREMENT_FIELDS');
    this.state.requirements.push({ id, title, spec, dependsOn, status: 'DEFINED', revision: this.state.revision });
    this.save();
    return this.state;
  }

  compileContract({ contractId }) {
    if (!contractId) throw new Error('CONTRACT_ID_REQUIRED');
    this.state.contractId = contractId;
    this.state.lifecyclePhase = 'CONTRACT_COMPILED';
    this.save();
    return this.state;
  }

  authorizeWork({ operatorId, scope, mode = 'COOPERATIVE_HUMAN_APPROVAL' }) {
    if (!operatorId || !scope) throw new Error('AUTHORIZATION_FIELDS_REQUIRED');
    if (!this.state.contractId) throw new Error('CONTRACT_REQUIRED_BEFORE_AUTHORIZATION');
    this.state.authorizations.push({
      operatorId,
      scope,
      mode,
      revision: this.state.revision,
      contractId: this.state.contractId,
      valid: true,
      authorizedAt: new Date().toISOString()
    });
    this.state.lifecyclePhase = 'AUTHORIZED';
    this.save();
    return this.state;
  }

  defineAcceptanceConditions(conditions) {
    if (!Array.isArray(conditions) || conditions.length === 0) throw new Error('INVALID_ACCEPTANCE_CONDITIONS');
    for (const c of conditions) {
      if (!c.id || !c.requirementId) throw new Error('INVALID_ACCEPTANCE_CONDITION_ENTRY');
      this.state.acceptanceDefinitions.push({
        id: c.id,
        requirementId: c.requirementId,
        revision: c.revision ?? this.state.revision,
        contractId: c.contractId ?? this.state.contractId
      });
    }
    this.save();
    return this.state.acceptanceDefinitions;
  }

  recordAcceptance({ conditionId = 'DEFAULT', scriptPath, exitCode, passed, stdoutDigest }) {
    if (!scriptPath || typeof passed !== 'boolean') throw new Error('INVALID_ACCEPTANCE_RECORD');
    this.state.acceptanceEvidence.push({
      conditionId,
      revision: this.state.revision,
      contractId: this.state.contractId,
      scriptPath,
      exitCode,
      passed,
      stdoutDigest,
      recordedAt: new Date().toISOString()
    });
    this.save();
    return this.state;
  }

  reviseRequirement({ requirementId, newSpec }) {
    const req = this.state.requirements.find((r) => r.id === requirementId);
    if (!req) throw new Error(`UNKNOWN_REQUIREMENT:${requirementId}`);
    this.state.historicalLineage.push({
      revision: this.state.revision,
      contractId: this.state.contractId,
      lifecyclePhase: this.state.lifecyclePhase,
      archivedAt: new Date().toISOString()
    });
    for (const auth of this.state.authorizations) {
      if (auth.revision === this.state.revision) auth.valid = false;
    }
    req.spec = newSpec;
    req.status = 'REVISED';
    this.state.revision += 1;
    req.revision = this.state.revision;
    this.state.contractId = null;
    this.state.lifecyclePhase = 'STALE';
    this.state.completionDecision = { completed: false, reason: 'REVISED_REQUIRES_REAUTHORIZATION' };
    this.save();
    return this.state;
  }

  completeProject() {
    const activeAuth = this.state.authorizations.find(
      (a) => a.valid && a.revision === this.state.revision && a.contractId === this.state.contractId
    );
    if (!activeAuth) {
      this.state.completionDecision = { completed: false, reason: 'ACTIVE_AUTHORIZATION_REQUIRED' };
      this.save();
      return this.state.completionDecision;
    }
    const required = this.state.acceptanceDefinitions.filter(
      (d) => d.revision === this.state.revision && d.contractId === this.state.contractId
    );
    if (required.length === 0) {
      this.state.completionDecision = { completed: false, reason: 'MANDATORY_ACCEPTANCE_CONDITIONS_UNDEFINED' };
      this.save();
      return this.state.completionDecision;
    }
    const missingOrFailed = [];
    for (const cond of required) {
      const matching = this.state.acceptanceEvidence.filter(
        (e) => e.conditionId === cond.id && e.revision === this.state.revision && e.contractId === this.state.contractId
      );
      const latest = matching.at(-1);
      if (!latest || latest.passed !== true) {
        missingOrFailed.push(cond.id);
      }
    }
    if (missingOrFailed.length > 0) {
      this.state.completionDecision = {
        completed: false,
        reason: 'MANDATORY_ACCEPTANCE_CONDITIONS_UNSATISFIED',
        missingOrFailed
      };
      this.save();
      return this.state.completionDecision;
    }
    this.state.lifecyclePhase = 'COMPLETED';
    this.state.completionDecision = { completed: true, reason: 'ALL_MANDATORY_CONDITIONS_VERIFIED', revision: this.state.revision };
    this.save();
    return this.state.completionDecision;
  }

  exportState() {
    return structuredClone(this.state);
  }
}
