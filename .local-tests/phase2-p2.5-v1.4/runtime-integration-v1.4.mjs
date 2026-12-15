import { PersistentGovernanceAuthority } from '../phase2-p2.5-v1.3/persistent-authority-v1.3.mjs';

export class AntigravityRuntimeBridge {
  constructor(authority) {
    this.authority = authority;
    this.hookLog = [];
  }

  handleHookEvent(event) {
    const decision = this.authority.evaluateRuntimeHook(event);
    const entry = {
      timestamp: new Date().toISOString(),
      eventType: event?.eventType || 'UNKNOWN',
      conversationId: event?.conversationId || null,
      actionType: event?.actionType || null,
      decision: decision.decision,
      mode: decision.mode,
      reason: decision.reason
    };
    this.hookLog.push(entry);
    return decision;
  }
}
