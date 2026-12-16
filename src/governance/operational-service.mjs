import path from 'node:path';
import { AuthoritativeGovernanceEngine } from './authoritative-core.mjs';
import {
  collectOperationalEvidence,
  generateSha256Manifest,
  verifyEvidencePackage,
} from './evidence-pipeline.mjs';

export class OperationalGovernanceService {
  constructor(opts = {}) {
    this.opts = {
      ...opts,
      approvedScripts: opts.approvedScripts instanceof Set ? opts.approvedScripts : (opts.approvedScripts ? new Set(opts.approvedScripts.map((p) => path.resolve(p))) : null),
    };
    this.engine = new AuthoritativeGovernanceEngine(this.opts);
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
    return this.engine.core.authorizeWork(params);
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
    return this.engine.executeAndRecordLocalAcceptance(params);
  }

  reviseRequirement(params) {
    return this.engine.reviseRequirement(params);
  }

  completeProject() {
    return this.engine.core.completeProject();
  }

  exportIntegratedRecord() {
    return this.engine.exportIntegratedRecord();
  }

  packageEvidence(outputDir) {
    const collected = collectOperationalEvidence(this, outputDir);
    const manifest = generateSha256Manifest(outputDir);
    const verification = verifyEvidencePackage(outputDir, collected.revision);
    return { collected, manifest, verification };
  }

  verifyPackagedEvidence(outputDir, expectedRevision = null) {
    return verifyEvidencePackage(outputDir, expectedRevision);
  }

  restoreIntegratedRecord({ unifiedStatePath, authorityStatePath, exportedRecord }) {
    this.engine = AuthoritativeGovernanceEngine.restoreIntegratedRecord({
      unifiedStatePath,
      authorityStatePath,
      operatorSecret: this.opts.operatorSecret,
      expectedOperatorId: this.opts.expectedOperatorId,
      exportedRecord
    });
    return this.getStatus();
  }
}
