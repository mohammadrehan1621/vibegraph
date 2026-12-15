import path from 'node:path';
import { UnifiedGovernanceCore } from './unified-core.mjs';
import {
  createMultiTurnSession,
  compileSessionContract,
  bindOfflinePipeline
} from '../../.local-tests/phase2-pilot-3/p3_evidence_governance.mjs';
import { LifecycleGovernanceAuthority } from '../../.local-tests/phase2-p2.5-v1.5/lifecycle-v1.5.mjs';

export class IntegratedGovernanceEngine {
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

  compileAndBind({ contractId }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    const compiled = compileSessionContract(this.discoverySession, {
      taskId: this.core.state.projectId,
      projectDir: this.core.state.workspaceRoot,
      scope: 'STAGE_3_1',
      gateBindings: {}
    });
    const pipeline = bindOfflinePipeline(this.discoverySession, compiled);
    this.core.compileContract({ contractId: compiled?.contractHash || contractId });
    return { compiled, pipeline, unifiedContractId: this.core.state.contractId };
  }
}
