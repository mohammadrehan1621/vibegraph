import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { UnifiedGovernanceCore } from './unified-core.mjs';
import { assessSessionReadiness } from '../../.local-tests/phase2-p2.4/p2_4-multiturn-engine.mjs';
import {
  createMultiTurnSession,
  compileSessionContract,
  bindOfflinePipeline
} from '../../.local-tests/phase2-pilot-3/p3_evidence_governance.mjs';
import { LifecycleGovernanceAuthority } from '../../.local-tests/phase2-p2.5-v1.5/lifecycle-v1.5.mjs';

export class AuthoritativeGovernanceEngine {
  constructor({ unifiedStatePath, authorityStatePath, operatorSecret, expectedOperatorId }) {
    this.core = new UnifiedGovernanceCore(unifiedStatePath);
    this.authority = new LifecycleGovernanceAuthority({
      stateFilePath: authorityStatePath,
      operatorSecret,
      expectedOperatorId
    });
    this.discoverySession = null;
    this.compiledContracts = [];
  }

  initializeProject({ projectId, workspaceRoot, conversationId, sessionId, intent }) {
    const state = this.core.registerProject({ projectId, workspaceRoot, conversationId, sessionId });
    this.discoverySession = createMultiTurnSession({ rawIntent: intent, sessionId });
    return { state, discoverySessionId: this.discoverySession.sessionId };
  }

  confirmNode({ nodeId = 'req-objective', confirmationMode = 'SCRIPTED_DEMO' } = {}) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    const nodes = this.discoverySession.graph?.nodes || this.discoverySession.nodes || [];
    const target = nodes.find((n) => (n.id || n.nodeId) === nodeId);
    if (!target) throw new Error(`UNKNOWN_DISCOVERY_NODE:${nodeId}`);
    target.status = 'CONFIRMED';
    target.confirmationMode = confirmationMode;
    return assessSessionReadiness(this.discoverySession);
  }

  compileAndBind({ scope = 'STAGE_3_1', gateBindings }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    if (!Array.isArray(gateBindings) || gateBindings.length === 0) {
      throw new Error('INVALID_GATE_BINDINGS');
    }
    const compiled = compileSessionContract(this.discoverySession, {
      taskId: this.core.state.projectId,
      projectDir: this.core.state.workspaceRoot,
      scope,
      gateBindings
    });
    const pipeline = bindOfflinePipeline(this.discoverySession, compiled);
    this.core.compileContract({ contractId: compiled.contractHash });
    this.compiledContracts.push({
      unifiedRevision: this.core.state.revision,
      discoveryRevision: this.discoverySession.currentRevision || 1,
      contractHash: compiled.contractHash,
      payload: JSON.parse(JSON.stringify(compiled))
    });
    return { compiled, pipeline, unifiedContractId: this.core.state.contractId };
  }

  reviseRequirement({ unifiedReqId, discoveryNodeId = 'req-objective', newSpec }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    if (!this.core.state?.requirements?.some((r) => r.id === unifiedReqId)) {
      throw new Error(`UNKNOWN_REQUIREMENT:${unifiedReqId}`);
    }
    const nodes = this.discoverySession.graph?.nodes || this.discoverySession.nodes || [];
    const target = nodes.find((n) => (n.id || n.nodeId) === discoveryNodeId);
    if (!target) throw new Error(`UNKNOWN_DISCOVERY_NODE:${discoveryNodeId}`);
    // Update node.value and rawIntent (consumed by compileSessionContract) and advance currentRevision
    target.value = newSpec;
    this.discoverySession.rawIntent = newSpec;
    if (this.discoverySession.graph) this.discoverySession.graph.rawIntent = newSpec;
    this.discoverySession.currentRevision = (this.discoverySession.currentRevision || 1) + 1;
    if (Array.isArray(this.discoverySession.revisionHistory)) {
      this.discoverySession.revisionHistory.push({
        revision: this.discoverySession.currentRevision,
        nodeId: discoveryNodeId,
        newValue: newSpec,
        at: new Date().toISOString()
      });
    }
    return this.core.reviseRequirement({ requirementId: unifiedReqId, newSpec });
  }

  executeAndRecordLocalAcceptance({ conditionId = 'DEFAULT', scriptPath }) {
    if (!fs.existsSync(scriptPath)) throw new Error(`ACCEPTANCE_SCRIPT_NOT_FOUND:${scriptPath}`);
    const startedAt = new Date().toISOString();
    const t0 = Date.now();
    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    try {
      stdout = execFileSync('node', [scriptPath], { encoding: 'utf8' });
    } catch (err) {
      exitCode = err.status ?? 1;
      stdout = err.stdout || '';
      stderr = err.stderr || '';
    }
    const finishedAt = new Date().toISOString();
    const durationMs = Date.now() - t0;
    const scriptSha256 = crypto.createHash('sha256').update(fs.readFileSync(scriptPath)).digest('hex');
    const stdoutDigest = crypto.createHash('sha256').update(stdout).digest('hex');
    const record = this.core.recordAcceptance({ conditionId, scriptPath, exitCode, passed: exitCode === 0, stdoutDigest });
    return {
      ...record,
      execution: {
        conditionId,
        scriptPath,
        scriptSha256,
        startedAt,
        finishedAt,
        durationMs,
        exitCode,
        passed: exitCode === 0,
        stdout,
        stderr,
        stdoutDigest,
      },
    };
  }

  exportIntegratedRecord() {
    return {
      unifiedState: this.core.exportState(),
      discoverySession: JSON.parse(JSON.stringify(this.discoverySession)),
      compiledContracts: JSON.parse(JSON.stringify(this.compiledContracts))
    };
  }

  static restoreIntegratedRecord({ unifiedStatePath, authorityStatePath, operatorSecret, expectedOperatorId, exportedRecord }) {
    const restored = new AuthoritativeGovernanceEngine({
      unifiedStatePath,
      authorityStatePath,
      operatorSecret,
      expectedOperatorId
    });
    restored.core.state = JSON.parse(JSON.stringify(exportedRecord.unifiedState));
    restored.core.save();
    restored.discoverySession = JSON.parse(JSON.stringify(exportedRecord.discoverySession));
    restored.compiledContracts = JSON.parse(JSON.stringify(exportedRecord.compiledContracts || []));
    return restored;
  }
}
