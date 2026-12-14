import assert from 'node:assert/strict';
import { createDefaultContradictionRegistry } from './p2_4-contradiction-engine.mjs';

const reg = createDefaultContradictionRegistry();

// 1. Distinguish INSUFFICIENT_INFORMATION when paired value is missing
const insuff = reg.evaluate({
  rawIntent: 'Build an e-commerce store',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-site-type', value: 'e-commerce', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-auth-payments', value: null, status: 'OPEN', blocking: true, dependsOn: ['q-site-type'] },
  ],
});
assert.equal(insuff.insufficientInformation.length, 1);
assert.equal(insuff.provenContradictions.length, 0);
assert.equal(insuff.hasBlockingContradictions, false);

// 2. Distinguish SUSPECTED_INCOMPATIBILITY when one side is INFERRED (unconfirmed)
const suspected = reg.evaluate({
  rawIntent: 'Build an e-commerce store',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-site-type', value: 'e-commerce', status: 'INFERRED', blocking: true, dependsOn: [] },
    { nodeId: 'q-auth-payments', value: 'None (static)', status: 'CONFIRMED', blocking: true, dependsOn: ['q-site-type'] },
  ],
});
assert.equal(suspected.suspectedIncompatibilities.length, 1);
assert.equal(suspected.provenContradictions.length, 0);
assert.equal(suspected.hasBlockingContradictions, true);

// 3. PROVEN_CONTRADICTION when both mutually exclusive requirements are CONFIRMED
const proven = reg.evaluate({
  rawIntent: 'Build an e-commerce store',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-site-type', value: 'e-commerce', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-auth-payments', value: 'None (static)', status: 'CONFIRMED', blocking: true, dependsOn: ['q-site-type'] },
  ],
});
assert.equal(proven.provenContradictions.length, 1);
assert.equal(proven.hasBlockingContradictions, true);
assert.equal(proven.unrestrictedNlSupported, false);

// 4. Conflicting constraints: zero-cost budget vs paid service + airgapped vs cloud-live-sync
const conflicts = reg.evaluate({
  rawIntent: 'Build a SaaS website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-budget-usd', value: '0', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-managed-db', value: 'managed-enterprise-saas', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-network-policy', value: 'offline-only-airgapped', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-sync', value: 'cloud-live-sync', status: 'CONFIRMED', blocking: true, dependsOn: [] },
  ],
});
assert.equal(conflicts.provenContradictions.filter((c) => c.category === 'CONFLICTING_CONSTRAINTS').length, 2);

// 5. Dependency incompatibility & withdrawn prerequisite
const depBad = reg.evaluate({
  rawIntent: 'Build a portfolio website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'req-base', value: 'static-only', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'req-cart', value: 'cart', status: 'CONFIRMED', blocking: true, dependsOn: ['req-base'], requiresDepValues: ['edge-workers'] },
    { nodeId: 'req-gone', value: 'old', status: 'WITHDRAWN', blocking: true, dependsOn: [] },
    { nodeId: 'req-child', value: 'needs-gone', status: 'CONFIRMED', blocking: true, dependsOn: ['req-gone'] },
  ],
});
assert.ok(depBad.provenContradictions.some((c) => c.category === 'DEPENDENCY_INCOMPATIBILITY'));
assert.ok(depBad.provenContradictions.some((c) => c.category === 'WITHDRAWN_PREREQUISITE'));

// 6. Stale confirmation (status === STALE and revision lag)
const staleRes = reg.evaluate({
  rawIntent: 'Build a portfolio website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'req-up', value: 'v2', status: 'CONFIRMED', blocking: true, dependsOn: [], lastModifiedRevision: 5, confirmedAtRevision: 5 },
    { nodeId: 'req-down', value: 'v1', status: 'CONFIRMED', blocking: true, dependsOn: ['req-up'], lastModifiedRevision: 2, confirmedAtRevision: 2 },
    { nodeId: 'req-stale', value: 'x', status: 'STALE', blocking: true, dependsOn: ['req-up'] },
  ],
});
assert.equal(staleRes.provenContradictions.filter((c) => c.category === 'STALE_CONFIRMATIONS').length, 2);

// 7. Unsupported combination & contradictory revision flag
const unsupp = reg.evaluate({
  rawIntent: 'Build an e-commerce website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-pay', value: 'raw-card-storage', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-rev', value: 'conflict', status: 'CONFIRMED', blocking: true, dependsOn: [], contradictoryRevisionFlag: true, contradictoryRevisionReason: 'Conflicts with rev 2' },
  ],
});
assert.ok(unsupp.provenContradictions.some((c) => c.category === 'UNSUPPORTED_COMBINATIONS'));
assert.ok(unsupp.provenContradictions.some((c) => c.category === 'CONTRADICTORY_REVISIONS'));

// 8. Extensible custom rule registration
reg.registerRule({
  ruleId: 'RULE_CUSTOM_SLA',
  category: 'CONFLICTING_CONSTRAINTS',
  evaluate(graph) {
    const sla = graph.nodes.find((n) => n.nodeId === 'q-sla' && n.value === '99.999%');
    const host = graph.nodes.find((n) => n.nodeId === 'q-hosting-mode' && n.value === 'hobby-single-node');
    if (sla && host) {
      return [{
        ruleId: 'RULE_CUSTOM_SLA',
        category: 'CONFLICTING_CONSTRAINTS',
        epistemicStatus: 'PROVEN_CONTRADICTION',
        blocking: true,
        nodeIds: ['q-sla', 'q-hosting-mode'],
        evidence: '99.999% SLA cannot be guaranteed on hobby-single-node.',
        suggestedResolutionPaths: ['Upgrade hosting mode'],
      }];
    }
    return [];
  },
});
const customRes = reg.evaluate({
  rawIntent: 'Build a SaaS website',
  domain: 'WEBSITE_ENGINEERING',
  nodes: [
    { nodeId: 'q-sla', value: '99.999%', status: 'CONFIRMED', blocking: true, dependsOn: [] },
    { nodeId: 'q-hosting-mode', value: 'hobby-single-node', status: 'CONFIRMED', blocking: true, dependsOn: [] },
  ],
});
assert.ok(customRes.provenContradictions.some((c) => c.ruleId === 'RULE_CUSTOM_SLA'));

console.log(JSON.stringify({ ok: true, contradictionEngineChecksPassed: 8, registeredRules: reg.listRules().length }));
