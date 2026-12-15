import { IntegratedGovernanceEngineV15 } from './integrated-core-v1.5.mjs';

export class IntegratedGovernanceEngineV16 extends IntegratedGovernanceEngineV15 {
  constructor(opts) {
    super(opts);
    this.compiledContracts = [];
  }

  compileAndBind({ scope = 'STAGE_3_1', gateBindings }) {
    const res = super.compileAndBind({ scope, gateBindings });
    this.compiledContracts.push({
      revision: this.core.state.revision,
      contractHash: res.compiled.contractHash,
      requirements: structuredClone(this.discoverySession?.graph?.nodes || this.discoverySession?.nodes || [])
    });
    return res;
  }

  reviseDiscoveryAndCore({ requirementId, newSpec }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    const nodes = this.discoverySession.graph?.nodes || this.discoverySession.nodes || [];
    if (nodes[0]) {
      nodes[0].text = newSpec;
      nodes[0].spec = newSpec;
    }
    this.discoverySession.revision = (this.discoverySession.revision || 1) + 1;
    return this.core.reviseRequirement({ requirementId, newSpec });
  }

  exportIntegratedRecord() {
    return {
      unifiedState: this.core.exportState(),
      discoverySession: JSON.parse(JSON.stringify(this.discoverySession)),
      compiledContracts: structuredClone(this.compiledContracts)
    };
  }

  static restoreIntegratedRecord({ unifiedStatePath, authorityStatePath, operatorSecret, expectedOperatorId, exportedRecord }) {
    const restored = new IntegratedGovernanceEngineV16({
      unifiedStatePath,
      authorityStatePath,
      operatorSecret,
      expectedOperatorId
    });
    restored.core.load();
    restored.discoverySession = structuredClone(exportedRecord.discoverySession);
    restored.compiledContracts = structuredClone(exportedRecord.compiledContracts || []);
    return restored;
  }
}
