import { UnifiedGovernanceCore } from './unified-core.mjs';
import { assessSessionReadiness } from '../../.local-tests/phase2-p2.4/p2_4-multiturn-engine.mjs';
import {
  createMultiTurnSession,
  compileSessionContract,
  bindOfflinePipeline
} from '../../.local-tests/phase2-pilot-3/p3_evidence_governance.mjs';
import { LifecycleGovernanceAuthority } from '../../.local-tests/phase2-p2.5-v1.5/lifecycle-v1.5.mjs';

export class IntegratedGovernanceEngineV14 {
  constructor({ unifiedStatePath, authorityStatePath, operatorSecret, expectedOperatorId }) {
    this.core = new UnifiedGovernanceCore(unifiedStatePath);
    this.authority = new LifecycleGovernanceAuthority({
      stateFilePath: authorityStatePath,
      operatorSecret,
      expectedOperatorId
    });
    this.discoverySession = null;
  }

  initializeProject({ projectId, workspaceRoot, conversationId, sessionId, intent }) {
    const state = this.core.registerProject({ projectId, workspaceRoot, conversationId, sessionId });
    this.discoverySession = createMultiTurnSession({ rawIntent: intent, sessionId });
    return { state, discoverySessionId: this.discoverySession.sessionId };
  }

  assessReadiness() {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    return assessSessionReadiness(this.discoverySession);
  }

  confirmAllRequirements({ confirmationMode = 'SCRIPTED_DEMO' } = {}) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    const nodes = this.discoverySession.graph?.nodes || this.discoverySession.nodes || [];
    for (const node of nodes) {
      if (node.status !== 'CONFIRMED') {
        node.status = 'CONFIRMED';
        node.confirmationMode = confirmationMode;
      }
    }
    return this.assessReadiness();
  }

  compileAndBind({ scope = 'STAGE_3_1', gateBindings }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    if (!Array.isArray(gateBindings) || gateBindings.length === 0) {
      throw new Error('INVALID_GATE_BINDINGS: non-empty array required');
    }
    const compiled = compileSessionContract(this.discoverySession, {
      taskId: this.core.state.projectId,
      projectDir: this.core.state.workspaceRoot,
      scope,
      gateBindings
    });
    const pipeline = bindOfflinePipeline(this.discoverySession, compiled);
    this.core.compileContract({ contractId: compiled.contractHash });
    return { compiled, pipeline, unifiedContractId: this.core.state.contractId };
  }
}
