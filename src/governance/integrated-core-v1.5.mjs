import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { IntegratedGovernanceEngineV14 } from './integrated-core-v1.4.mjs';

export class IntegratedGovernanceEngineV15 extends IntegratedGovernanceEngineV14 {
  confirmRequirement({ requirementId, confirmationMode = 'SCRIPTED_DEMO' }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    const nodes = this.discoverySession.graph?.nodes || this.discoverySession.nodes || [];
    const target = nodes.find((n) => n.id === requirementId);
    if (!target) throw new Error(`UNKNOWN_DISCOVERY_NODE:${requirementId}`);
    target.status = 'CONFIRMED';
    target.confirmationMode = confirmationMode;
    return this.assessReadiness();
  }

  executeAndRecordLocalAcceptance({ scriptPath }) {
    if (!fs.existsSync(scriptPath)) throw new Error(`ACCEPTANCE_SCRIPT_NOT_FOUND:${scriptPath}`);
    let stdout = '';
    let exitCode = 0;
    try {
      stdout = execFileSync('node', [scriptPath], { encoding: 'utf8' });
    } catch (err) {
      exitCode = err.status ?? 1;
      stdout = err.stdout || '';
    }
    const stdoutDigest = crypto.createHash('sha256').update(stdout).digest('hex');
    return this.core.recordAcceptance({
      scriptPath,
      exitCode,
      passed: exitCode === 0,
      stdoutDigest
    });
  }

  reviseDiscoveryAndCore({ requirementId, newSpec }) {
    if (!this.discoverySession) throw new Error('DISCOVERY_SESSION_NOT_INITIALIZED');
    this.discoverySession.revision = (this.discoverySession.revision || 1) + 1;
    return this.core.reviseRequirement({ requirementId, newSpec });
  }

  exportIntegratedRecord() {
    return {
      unifiedState: this.core.exportState(),
      discoverySessionId: this.discoverySession?.sessionId || null,
      discoveryRevision: this.discoverySession?.revision || 1
    };
  }

  static restoreIntegratedRecord({ unifiedStatePath, authorityStatePath, operatorSecret, expectedOperatorId }) {
    const restored = new IntegratedGovernanceEngineV15({
      unifiedStatePath,
      authorityStatePath,
      operatorSecret,
      expectedOperatorId
    });
    restored.core.load();
    return restored;
  }
}
