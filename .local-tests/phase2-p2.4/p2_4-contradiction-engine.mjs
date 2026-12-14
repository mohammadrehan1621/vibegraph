import { isUnsupportedDomain } from '../intent-compiler-cycle02/cycle02-engine.mjs';

export const EPISTEMIC_STATUSES = [
  'PROVEN_CONTRADICTION',
  'SUSPECTED_INCOMPATIBILITY',
  'INSUFFICIENT_INFORMATION',
];

const STATIC_MODES = new Set(['none (static)', 'static-only', 'static-html', 'no-backend']);
const DYNAMIC_AUTH_PAY = new Set(['stripe-checkout', 'server-auth-db', 'pci-checkout', 'oauth2-session-db', 'oauth2 only']);
const ONLINE_SYNC_MODES = new Set(['cloud-live-sync', 'external-api-realtime', 'hosted-saas-webhook']);
const OFFLINE_MODES = new Set(['offline-only-airgapped', 'airgapped-local']);

function norm(v) {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

function isConfirmed(node) {
  return Boolean(node && node.status === 'CONFIRMED');
}

function isInactive(node) {
  return Boolean(node && (node.status === 'WITHDRAWN' || node.status === 'REJECTED'));
}

function isMissingValue(node) {
  return !node || node.value === null || node.value === undefined || (typeof node.value === 'string' && !node.value.trim());
}

export function createDefaultContradictionRegistry() {
  const rules = [];

  function registerRule(rule) {
    if (!rule || typeof rule.ruleId !== 'string' || !rule.ruleId.trim()) {
      throw new Error('Contradiction rule requires non-empty ruleId');
    }
    if (typeof rule.evaluate !== 'function') {
      throw new Error(`Contradiction rule '${rule.ruleId}' requires evaluate(graph) function`);
    }
    if (rules.some((r) => r.ruleId === rule.ruleId)) {
      throw new Error(`Duplicate contradiction ruleId: ${rule.ruleId}`);
    }
    rules.push(rule);
  }

  // 1. Mutually exclusive requirements (generalized pair/capability table + site-type/payment compatibility)
  registerRule({
    ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
    category: 'MUTUALLY_EXCLUSIVE_REQUIREMENTS',
    evaluate(graph) {
      const findings = [];
      const nodes = graph.nodes || [];
      const siteType = nodes.find((n) => n.nodeId === 'q-site-type');
      const pay = nodes.find((n) => n.nodeId === 'q-auth-payments');
      const hosting = nodes.find((n) => n.nodeId === 'q-hosting-mode');

      if (siteType && !isInactive(siteType) && pay && !isInactive(pay)) {
        if (isMissingValue(siteType) || isMissingValue(pay)) {
          findings.push({
            ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            category: 'MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            epistemicStatus: 'INSUFFICIENT_INFORMATION',
            blocking: false,
            nodeIds: ['q-site-type', 'q-auth-payments'],
            evidence: 'Site type or auth/payments constraint lacks a value; compatibility cannot yet be proven.',
            suggestedResolutionPaths: ['Clarify q-site-type and q-auth-payments'],
          });
        } else if (norm(siteType.value) === 'e-commerce' && (STATIC_MODES.has(norm(pay.value)) || norm(pay.value) === 'oauth2 only')) {
          const bothConfirmed = isConfirmed(siteType) && isConfirmed(pay);
          findings.push({
            ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            category: 'MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            epistemicStatus: bothConfirmed ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
            blocking: true,
            nodeIds: ['q-site-type', 'q-auth-payments'],
            evidence: `e-commerce site requires payment/checkout support, incompatible with '${pay.value}'.`,
            suggestedResolutionPaths: ['Change q-auth-payments to stripe-checkout or server-auth-db', 'Change q-site-type away from e-commerce'],
          });
        }
      }

      if (hosting && !isInactive(hosting) && pay && !isInactive(pay) && !isMissingValue(hosting) && !isMissingValue(pay)) {
        if (STATIC_MODES.has(norm(hosting.value)) && DYNAMIC_AUTH_PAY.has(norm(pay.value))) {
          const bothConfirmed = isConfirmed(hosting) && isConfirmed(pay);
          findings.push({
            ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            category: 'MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            epistemicStatus: bothConfirmed ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
            blocking: true,
            nodeIds: ['q-hosting-mode', 'q-auth-payments'],
            evidence: `Hosting mode '${hosting.value}' cannot execute server-backed capability '${pay.value}'.`,
            suggestedResolutionPaths: ['Upgrade q-hosting-mode to edge-workers/fullstack', 'Downgrade q-auth-payments to None (static)'],
          });
        }
      }

      for (const pair of graph.exclusionPairs || []) {
        const a = nodes.find((n) => n.nodeId === pair.nodeA);
        const b = nodes.find((n) => n.nodeId === pair.nodeB);
        if (!a || !b || isInactive(a) || isInactive(b) || isMissingValue(a) || isMissingValue(b)) continue;
        if (norm(a.value) === norm(pair.valueA) && norm(b.value) === norm(pair.valueB)) {
          const bothConfirmed = isConfirmed(a) && isConfirmed(b);
          findings.push({
            ruleId: 'RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            category: 'MUTUALLY_EXCLUSIVE_REQUIREMENTS',
            epistemicStatus: bothConfirmed ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
            blocking: pair.blocking !== false,
            nodeIds: [a.nodeId, b.nodeId],
            evidence: pair.reason || `Declared mutual exclusion between '${a.nodeId}=${a.value}' and '${b.nodeId}=${b.value}'.`,
            suggestedResolutionPaths: [`Revise ${a.nodeId} or ${b.nodeId}`],
          });
        }
      }
      return findings;
    },
  });

  // 2. Conflicting constraints (numeric budget/latency or airgapped-vs-online constraints)
  registerRule({
    ruleId: 'RULE_CONFLICTING_CONSTRAINTS',
    category: 'CONFLICTING_CONSTRAINTS',
    evaluate(graph) {
      const findings = [];
      const nodes = (graph.nodes || []).filter((n) => !isInactive(n));
      const budget = nodes.find((n) => n.nodeId === 'q-budget-usd' || n.constraintKey === 'maxBudgetUsd');
      const paidNodes = nodes.filter((n) => n.requiresPaidService === true || norm(n.value) === 'managed-enterprise-saas');

      if (budget && !isMissingValue(budget)) {
        const bNum = Number(budget.value);
        if (Number.isFinite(bNum) && bNum <= 0 && paidNodes.length > 0) {
          for (const pn of paidNodes) {
            const bothConfirmed = isConfirmed(budget) && isConfirmed(pn);
            findings.push({
              ruleId: 'RULE_CONFLICTING_CONSTRAINTS',
              category: 'CONFLICTING_CONSTRAINTS',
              epistemicStatus: bothConfirmed ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
              blocking: true,
              nodeIds: [budget.nodeId, pn.nodeId],
              evidence: `Zero-cost budget constraint (${budget.value}) conflicts with paid requirement '${pn.nodeId}'.`,
              suggestedResolutionPaths: [`Remove/revise paid node '${pn.nodeId}'`, 'Increase budget constraint'],
            });
          }
        }
      }

      const net = nodes.find((n) => n.nodeId === 'q-network-policy' || n.constraintKey === 'networkPolicy');
      const online = nodes.filter((n) => ONLINE_SYNC_MODES.has(norm(n.value)) || n.requiresExternalNetwork === true);
      if (net && OFFLINE_MODES.has(norm(net.value))) {
        for (const on of online) {
          const bothConfirmed = isConfirmed(net) && isConfirmed(on);
          findings.push({
            ruleId: 'RULE_CONFLICTING_CONSTRAINTS',
            category: 'CONFLICTING_CONSTRAINTS',
            epistemicStatus: bothConfirmed ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
            blocking: true,
            nodeIds: [net.nodeId, on.nodeId],
            evidence: `Airgapped/offline constraint '${net.value}' conflicts with external-network node '${on.nodeId}'.`,
            suggestedResolutionPaths: [`Withdraw or revise '${on.nodeId}'`, `Relax '${net.nodeId}'`],
          });
        }
      }

      return findings;
    },
  });

  // 3. Dependency incompatibility & 4. Withdrawn prerequisites
  registerRule({
    ruleId: 'RULE_DEPENDENCY_AND_WITHDRAWAL',
    category: 'DEPENDENCY_INCOMPATIBILITY',
    evaluate(graph) {
      const findings = [];
      const nodes = graph.nodes || [];
      const byId = new Map(nodes.map((n) => [n.nodeId, n]));

      for (const n of nodes) {
        if (isInactive(n)) continue;
        for (const depId of n.dependsOn || []) {
          const dep = byId.get(depId);
          if (!dep) {
            findings.push({
              ruleId: 'RULE_DEPENDENCY_AND_WITHDRAWAL',
              category: 'DEPENDENCY_INCOMPATIBILITY',
              epistemicStatus: 'PROVEN_CONTRADICTION',
              blocking: true,
              nodeIds: [n.nodeId],
              evidence: `Active requirement '${n.nodeId}' depends on nonexistent prerequisite '${depId}'.`,
              suggestedResolutionPaths: [`Add prerequisite '${depId}'`, `Remove dependency from '${n.nodeId}'`],
            });
            continue;
          }
          if (dep.status === 'WITHDRAWN' || dep.status === 'REJECTED') {
            findings.push({
              ruleId: 'RULE_DEPENDENCY_AND_WITHDRAWAL',
              category: 'WITHDRAWN_PREREQUISITE',
              epistemicStatus: 'PROVEN_CONTRADICTION',
              blocking: true,
              nodeIds: [n.nodeId, dep.nodeId],
              evidence: `Active requirement '${n.nodeId}' depends on ${dep.status} prerequisite '${dep.nodeId}'.`,
              suggestedResolutionPaths: [`Withdraw '${n.nodeId}'`, `Re-anchor '${n.nodeId}' to an active prerequisite`, `Restore '${dep.nodeId}'`],
            });
            continue;
          }
          if (Array.isArray(n.requiresDepValues) && n.requiresDepValues.length > 0) {
            if (isMissingValue(dep)) {
              findings.push({
                ruleId: 'RULE_DEPENDENCY_AND_WITHDRAWAL',
                category: 'DEPENDENCY_INCOMPATIBILITY',
                epistemicStatus: 'INSUFFICIENT_INFORMATION',
                blocking: false,
                nodeIds: [n.nodeId, dep.nodeId],
                evidence: `Prerequisite '${dep.nodeId}' value is still open; compatibility with '${n.nodeId}' cannot be proven yet.`,
                suggestedResolutionPaths: [`Clarify '${dep.nodeId}'`],
              });
            } else if (!n.requiresDepValues.map(norm).includes(norm(dep.value))) {
              const bothConfirmed = isConfirmed(n) && isConfirmed(dep);
              findings.push({
                ruleId: 'RULE_DEPENDENCY_AND_WITHDRAWAL',
                category: 'DEPENDENCY_INCOMPATIBILITY',
                epistemicStatus: bothConfirmed ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
                blocking: true,
                nodeIds: [n.nodeId, dep.nodeId],
                evidence: `'${n.nodeId}' requires '${dep.nodeId}' in [${n.requiresDepValues.join(', ')}], got '${dep.value}'.`,
                suggestedResolutionPaths: [`Revise '${dep.nodeId}'`, `Revise or withdraw '${n.nodeId}'`],
              });
            }
          }
        }
      }
      return findings;
    },
  });

  // 5. Stale confirmations & stale provenance
  registerRule({
    ruleId: 'RULE_STALE_CONFIRMATIONS',
    category: 'STALE_CONFIRMATIONS',
    evaluate(graph) {
      const findings = [];
      const nodes = graph.nodes || [];
      const byId = new Map(nodes.map((n) => [n.nodeId, n]));

      for (const n of nodes) {
        if (isInactive(n)) continue;
        if (n.status === 'STALE') {
          findings.push({
            ruleId: 'RULE_STALE_CONFIRMATIONS',
            category: 'STALE_CONFIRMATIONS',
            epistemicStatus: 'PROVEN_CONTRADICTION',
            blocking: true,
            nodeIds: [n.nodeId],
            evidence: `Requirement '${n.nodeId}' is STALE after upstream change and requires explicit revalidation.`,
            suggestedResolutionPaths: [`Re-confirm or revise '${n.nodeId}'`],
          });
        } else if (isConfirmed(n) && typeof n.confirmedAtRevision === 'number') {
          for (const depId of n.dependsOn || []) {
            const dep = byId.get(depId);
            const depValueRev = typeof dep?.valueModifiedAtRevision === 'number' ? dep.valueModifiedAtRevision : dep?.lastModifiedRevision;
            if (dep && typeof depValueRev === 'number' && depValueRev > n.confirmedAtRevision) {
              findings.push({
                ruleId: 'RULE_STALE_CONFIRMATIONS',
                category: 'STALE_CONFIRMATIONS',
                epistemicStatus: 'PROVEN_CONTRADICTION',
                blocking: true,
                nodeIds: [n.nodeId, dep.nodeId],
                evidence: `Confirmation of '${n.nodeId}' at rev ${n.confirmedAtRevision} predates upstream '${dep.nodeId}' value revision ${depValueRev}.`,
                suggestedResolutionPaths: [`Revalidate '${n.nodeId}'`],
              });
            }
          }
        }
        if (Array.isArray(n.provenance) && n.provenance.some((p) => p?.stale === true)) {
          findings.push({
            ruleId: 'RULE_STALE_CONFIRMATIONS',
            category: 'STALE_CONFIRMATIONS',
            epistemicStatus: 'PROVEN_CONTRADICTION',
            blocking: true,
            nodeIds: [n.nodeId],
            evidence: `Node '${n.nodeId}' carries stale provenance evidence.`,
            suggestedResolutionPaths: [`Refresh provenance for '${n.nodeId}'`],
          });
        }
      }
      return findings;
    },
  });

  // 6. Unsupported combinations
  registerRule({
    ruleId: 'RULE_UNSUPPORTED_COMBINATIONS',
    category: 'UNSUPPORTED_COMBINATIONS',
    evaluate(graph) {
      const findings = [];
      const nodes = graph.nodes || [];
      if (graph.domain === 'UNSUPPORTED_NON_WEBSITE' || isUnsupportedDomain(graph.rawIntent) || nodes.some((n) => n.unsupportedDomain)) {
        findings.push({
          ruleId: 'RULE_UNSUPPORTED_COMBINATIONS',
          category: 'UNSUPPORTED_COMBINATIONS',
          epistemicStatus: 'PROVEN_CONTRADICTION',
          blocking: true,
          nodeIds: nodes.filter((n) => n.unsupportedDomain).map((n) => n.nodeId),
          evidence: 'Intent or requirement lies outside the bounded WEBSITE_ENGINEERING domain.',
          suggestedResolutionPaths: ['Revise primary objective into WEBSITE_ENGINEERING scope'],
        });
      }
      const pci = nodes.find((n) => !isInactive(n) && norm(n.value).includes('raw-card-storage'));
      if (pci) {
        findings.push({
          ruleId: 'RULE_UNSUPPORTED_COMBINATIONS',
          category: 'UNSUPPORTED_COMBINATIONS',
          epistemicStatus: isConfirmed(pci) ? 'PROVEN_CONTRADICTION' : 'SUSPECTED_INCOMPATIBILITY',
          blocking: true,
          nodeIds: [pci.nodeId],
          evidence: 'Raw payment card storage is unsupported; must use hosted tokenization (e.g., stripe-checkout).',
          suggestedResolutionPaths: [`Replace '${pci.nodeId}' value with hosted payment provider`],
        });
      }
      return findings;
    },
  });

  // 7. Contradictory revisions
  registerRule({
    ruleId: 'RULE_CONTRADICTORY_REVISIONS',
    category: 'CONTRADICTORY_REVISIONS',
    evaluate(graph) {
      const findings = [];
      for (const n of graph.nodes || []) {
        if (isInactive(n)) continue;
        if (n.contradictoryRevisionFlag) {
          findings.push({
            ruleId: 'RULE_CONTRADICTORY_REVISIONS',
            category: 'CONTRADICTORY_REVISIONS',
            epistemicStatus: 'PROVEN_CONTRADICTION',
            blocking: true,
            nodeIds: [n.nodeId],
            evidence: n.contradictoryRevisionReason || `Node '${n.nodeId}' has an unresolved contradictory revision.`,
            suggestedResolutionPaths: [`Resolve contradictory revision on '${n.nodeId}'`],
          });
        }
      }
      return findings;
    },
  });

  return {
    registerRule,
    listRules: () => rules.map((r) => ({ ruleId: r.ruleId, category: r.category })),
    evaluate(graph) {
      const allFindings = [];
      for (const r of rules) {
        const res = r.evaluate(graph) || [];
        for (const f of res) {
          allFindings.push({
            ...f,
            limitationNote: 'Bounded deterministic rule evaluation; not unrestricted natural-language NLI.',
          });
        }
      }
      const provenContradictions = allFindings.filter((f) => f.epistemicStatus === 'PROVEN_CONTRADICTION');
      const suspectedIncompatibilities = allFindings.filter((f) => f.epistemicStatus === 'SUSPECTED_INCOMPATIBILITY');
      const insufficientInformation = allFindings.filter((f) => f.epistemicStatus === 'INSUFFICIENT_INFORMATION');
      const blockingFindings = allFindings.filter((f) => f.blocking && f.epistemicStatus !== 'INSUFFICIENT_INFORMATION');

      return {
        boundedDeterministicOnly: true,
        unrestrictedNlSupported: false,
        hasBlockingContradictions: blockingFindings.length > 0,
        blockingContradictions: blockingFindings,
        provenContradictions,
        suspectedIncompatibilities,
        insufficientInformation,
        findings: allFindings,
      };
    },
  };
}
