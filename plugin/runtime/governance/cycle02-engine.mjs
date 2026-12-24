import crypto from 'node:crypto';

export const NODE_STATUSES = ['OPEN', 'INFERRED', 'RECOMMENDED', 'CONFIRMED', 'REJECTED', 'STALE'];
export const UNCERTAINTY_LEVELS = ['LOW', 'MEDIUM', 'HIGH'];
export const DEFAULT_LIMITS = { maxQuestions: 10, maxProposedNodesPerTurn: 8, providerTimeoutMs: 5000, maxExcerptLength: 4096, maxPayloadBytes: 65536, maxTotalGraphNodes: 50 };

export function isUnsupportedDomain(intent) {
  const lower = String(intent || '').toLowerCase();
  return !/e-?commerce|shop|store|checkout|cart|portfolio|personal|resume|showcase|business|agency|company|saas|landing|website|web\s*app|site/.test(lower);
}

export function sha256Hex(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex').toUpperCase();
}

export class DiscoveryProvider {
  constructor(providerId, methodologyId) {
    if (!providerId || !methodologyId) throw new Error('providerId and methodologyId are required');
    this.providerId = providerId;
    this.methodologyId = methodologyId;
  }
  async proposeDecomposition(_input) {
    throw new Error('Not implemented');
  }
  async proposeFollowUp(_input) {
    throw new Error('Not implemented');
  }
}

export class MockDiscoveryProvider extends DiscoveryProvider {
  constructor(providerId = 'mock-replay-v1', methodologyId = 'mock-replay', fixtures = {}) {
    super(providerId, methodologyId);
    this.fixtures = fixtures;
  }
  async proposeDecomposition({ rawIntent }) {
    if (this.fixtures.onDecompose) return this.fixtures.onDecompose(rawIntent);
    const unsupported = isUnsupportedDomain(rawIntent);
    const nodes = [
      {
        nodeId: 'req-objective',
        type: 'OBJECTIVE',
        label: 'Primary Objective',
        value: rawIntent,
        status: 'INFERRED',
        blocking: true,
        dependsOn: [],
        uncertainty: { level: 'LOW', reason: 'Direct user statement' },
        proposedBy: 'AI',
      },
      {
        nodeId: 'q-site-type',
        type: 'QUESTION',
        label: 'Website Category',
        value: null,
        status: 'OPEN',
        blocking: true,
        dependsOn: ['req-objective'],
        uncertainty: { level: 'MEDIUM', reason: 'Needs user selection' },
        proposedBy: 'AI',
      },
    ];
    if (unsupported) {
      nodes.push({
        nodeId: 'q-domain-expert',
        type: 'ASSUMPTION',
        label: 'Unsupported Domain Capability Boundary',
        value: 'Domain-specific engineering pack required',
        status: 'OPEN',
        blocking: true,
        dependsOn: ['req-objective'],
        uncertainty: { level: 'HIGH', reason: 'Outside supported website engineering domain' },
        unsupportedDomain: true,
        proposedBy: 'AI',
      });
    }
    return { providerId: this.providerId, methodologyId: this.methodologyId, nodes };
  }
  async proposeFollowUp({ graph, targetNodeId }) {
    if (this.fixtures.onFollowUp) return this.fixtures.onFollowUp(graph, targetNodeId);
    return { providerId: this.providerId, methodologyId: this.methodologyId, nodes: [] };
  }
}

export function validateProvenance(prov, { maxExcerptLength = DEFAULT_LIMITS.maxExcerptLength } = {}) {
  if (!prov || typeof prov !== 'object') throw new Error('Provenance must be an object');
  if (typeof prov.sourceId !== 'string' || !prov.sourceId.trim()) throw new Error('Provenance missing sourceId');
  if (!['URL', 'DOC', 'STANDARD'].includes(prov.sourceType)) throw new Error('Invalid provenance sourceType');
  if (typeof prov.uri !== 'string' || !prov.uri.trim()) throw new Error('Provenance missing uri');
  if (typeof prov.excerpt !== 'string' || !prov.excerpt.trim()) throw new Error('Provenance missing excerpt');
  if (prov.excerpt.length > maxExcerptLength) throw new Error(`Provenance excerpt exceeds ${maxExcerptLength} chars`);
  if (typeof prov.excerptHash !== 'string' || prov.excerptHash.toUpperCase() !== sha256Hex(prov.excerpt)) {
    throw new Error('Fabricated or mismatched provenance excerptHash');
  }
  return true;
}

export function validateProposedDelta(delta, { maxProposedNodes = DEFAULT_LIMITS.maxProposedNodesPerTurn, maxPayloadBytes = DEFAULT_LIMITS.maxPayloadBytes } = {}) {
  if (!delta || typeof delta !== 'object' || !Array.isArray(delta.nodes)) {
    throw new Error('Malformed provider response: nodes array required');
  }
  if (Buffer.byteLength(JSON.stringify(delta), 'utf8') > maxPayloadBytes) {
    throw new Error(`Provider payload exceeds maxPayloadBytes (${maxPayloadBytes})`);
  }
  if (delta.nodes.length > maxProposedNodes) {
    throw new Error(`Provider exceeded maxProposedNodesPerTurn (${maxProposedNodes})`);
  }
  const seen = new Set();
  for (const n of delta.nodes) {
    if (!n || typeof n.nodeId !== 'string' || !n.nodeId.trim()) throw new Error('Proposed node missing nodeId');
    if (seen.has(n.nodeId)) throw new Error(`Duplicate nodeId in proposal: ${n.nodeId}`);
    seen.add(n.nodeId);
    if (n.status === 'CONFIRMED') throw new Error(`Unauthorized state transition: provider cannot set CONFIRMED on '${n.nodeId}'`);
    if (n.status && !NODE_STATUSES.includes(n.status)) throw new Error(`Invalid node status '${n.status}'`);
    if (n.uncertainty) {
      if (!UNCERTAINTY_LEVELS.includes(n.uncertainty.level)) throw new Error('Invalid uncertainty level');
    }
    if (Array.isArray(n.provenance)) {
      for (const p of n.provenance) validateProvenance(p);
    }
  }
  return delta;
}

export function detectCycle(nodes) {
  const map = new Map(nodes.map((n) => [n.nodeId, n.dependsOn || []]));
  const visiting = new Set();
  const visited = new Set();
  const dfs = (id) => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const dep of map.get(id) || []) {
      if (map.has(dep) && dfs(dep)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const n of nodes) {
    if (dfs(n.nodeId)) return true;
  }
  return false;
}

export async function runProviderWithLimits(provider, method, input, { timeoutMs = DEFAULT_LIMITS.providerTimeoutMs, maxProposedNodes = DEFAULT_LIMITS.maxProposedNodesPerTurn } = {}) {
  if (!(provider instanceof DiscoveryProvider)) throw new Error('Invalid DiscoveryProvider instance');
  const timer = new Promise((_, reject) => setTimeout(() => reject(new Error(`Provider timeout after ${timeoutMs}ms`)), timeoutMs));
  const raw = await Promise.race([provider[method](input), timer]);
  return validateProposedDelta(raw, { maxProposedNodes });
}

export function createGraph(rawIntent, delta) {
  const validated = validateProposedDelta(delta);
  const domain = isUnsupportedDomain(rawIntent) ? 'UNSUPPORTED_NON_WEBSITE' : 'WEBSITE_ENGINEERING';
  const nodes = validated.nodes.map((n) => ({
    ...n,
    dependsOn: Array.isArray(n.dependsOn) ? [...n.dependsOn] : [],
    uncertainty: n.uncertainty || { level: 'HIGH', reason: 'Uncited proposal' },
  }));
  if (domain === 'UNSUPPORTED_NON_WEBSITE' && !nodes.some((n) => n.unsupportedDomain && n.blocking)) {
    nodes.push({
      nodeId: 'q-domain-expert',
      type: 'ASSUMPTION',
      label: 'Unsupported Domain Capability Boundary',
      value: 'Domain-specific engineering pack required',
      status: 'OPEN',
      blocking: true,
      dependsOn: [],
      uncertainty: { level: 'HIGH', reason: 'Enforced deterministic domain boundary' },
      unsupportedDomain: true,
      proposedBy: 'RULE',
    });
  }
  return { rawIntent, domain, nodes, compiledStale: false, history: [] };
}

export function confirmNode(graph, nodeId, value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Value for '${nodeId}' must be non-empty`);
  const node = graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown node: ${nodeId}`);
  if (node.unsupportedDomain) throw new Error('Unsupported domain capability cannot be bypassed by manual confirmation');
  node.value = value.trim();
  node.status = 'CONFIRMED';
  node.uncertainty = { level: 'LOW', reason: 'Explicitly confirmed by human' };
  if (nodeId === 'req-objective') {
    graph.rawIntent = node.value;
    if (isUnsupportedDomain(node.value)) {
      graph.domain = 'UNSUPPORTED_NON_WEBSITE';
      if (!graph.nodes.some((n) => n.nodeId === 'q-domain-expert')) {
        graph.nodes.push({
          nodeId: 'q-domain-expert',
          type: 'ASSUMPTION',
          label: 'Unsupported Domain Capability Boundary',
          value: 'Domain-specific engineering pack required',
          status: 'OPEN',
          blocking: true,
          dependsOn: ['req-objective'],
          uncertainty: { level: 'HIGH', reason: 'Outside supported website engineering domain' },
          unsupportedDomain: true,
          proposedBy: 'RULE',
        });
      }
    }
  }
  graph.compiledStale = true;
  graph.history.push({ action: 'CONFIRM', nodeId, value: node.value });
  return graph;
}

export function recalibrateOnChange(graph, nodeId, newValue) {
  if (detectCycle(graph.nodes)) throw new Error('Dependency cycle detected');
  confirmNode(graph, nodeId, newValue);
  const stale = new Set();
  const queue = [nodeId];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const n of graph.nodes) {
      if ((n.dependsOn || []).includes(cur) && !stale.has(n.nodeId)) {
        stale.add(n.nodeId);
        n.status = 'STALE';
        queue.push(n.nodeId);
      }
    }
  }
  graph.compiledStale = true;
  return { graph, staleNodes: [...stale].sort() };
}

export function assessReadiness(graph, { maxQuestions = DEFAULT_LIMITS.maxQuestions } = {}) {
  if (!graph || !Array.isArray(graph.nodes) || graph.nodes.length === 0 || graph.nodes.some((n) => !n || typeof n.nodeId !== 'string' || !n.nodeId.trim())) {
    return { engineeringReady: false, classification: 'BLOCKED_EMPTY_OR_CORRUPT_GRAPH', blockingOpen: [], stoppingReason: 'EMPTY_OR_CORRUPT_GRAPH' };
  }
  const ids = new Set();
  for (const n of graph.nodes) {
    if (ids.has(n.nodeId)) return { engineeringReady: false, classification: 'BLOCKED_DUPLICATE_NODE_ID', blockingOpen: [n.nodeId], stoppingReason: `DUPLICATE_NODE:${n.nodeId}` };
    ids.add(n.nodeId);
    if (Array.isArray(n.provenance)) {
      if (n.provenance.some((p) => p?.stale === true)) return { engineeringReady: false, classification: 'BLOCKED_STALE_PROVENANCE', blockingOpen: [n.nodeId], stoppingReason: 'STALE_PROVENANCE' };
      if (n.provenance.some((p) => p?.conflictsWith)) return { engineeringReady: false, classification: 'BLOCKED_CONFLICTING_EVIDENCE', blockingOpen: [n.nodeId], stoppingReason: 'CONFLICTING_EVIDENCE' };
    }
  }
  for (const n of graph.nodes) {
    for (const d of n.dependsOn || []) {
      if (!ids.has(d)) return { engineeringReady: false, classification: 'BLOCKED_MISSING_DEPENDENCY', blockingOpen: [n.nodeId], stoppingReason: `UNKNOWN_DEP:${d}` };
    }
  }
  if (detectCycle(graph.nodes)) {
    return { engineeringReady: false, classification: 'BLOCKED_DEPENDENCY_CYCLE', blockingOpen: [], stoppingReason: 'DEPENDENCY_CYCLE' };
  }
  if (graph.domain === 'UNSUPPORTED_NON_WEBSITE' || graph.nodes.some((n) => n.unsupportedDomain)) {
    return { engineeringReady: false, classification: 'BLOCKED_UNSUPPORTED_DOMAIN', blockingOpen: ['q-domain-expert'], stoppingReason: 'UNSUPPORTED_DOMAIN' };
  }
  const siteType = graph.nodes.find((n) => n.nodeId === 'q-site-type');
  const pay = graph.nodes.find((n) => n.nodeId === 'q-auth-payments');
  if (siteType?.value === 'e-commerce' && pay?.status === 'CONFIRMED' && (pay?.value === 'None (static)' || pay?.value === 'OAuth2 only')) {
    return { engineeringReady: false, classification: 'BLOCKED_CONTRADICTION', blockingOpen: ['q-auth-payments'], stoppingReason: 'CONTRADICTION_DETECTED' };
  }
  const highUncertaintyBlocking = graph.nodes.filter((n) => n.blocking && n.uncertainty?.level === 'HIGH').map((n) => n.nodeId);
  if (highUncertaintyBlocking.length > 0) {
    return { engineeringReady: false, classification: 'BLOCKED_HIGH_UNCERTAINTY', blockingOpen: highUncertaintyBlocking, stoppingReason: 'HIGH_UNCERTAINTY' };
  }
  const blockingOpen = graph.nodes.filter((n) => (n.blocking || n.status === 'STALE') && n.status !== 'CONFIRMED').map((n) => n.nodeId);
  const budgetExhausted = graph.nodes.length >= maxQuestions;
  const engineeringReady = blockingOpen.length === 0;
  return {
    engineeringReady,
    classification: engineeringReady ? 'ENGINEERING_READY' : 'BLOCKED_UNRESOLVED_REQUIREMENTS',
    blockingOpen,
    stoppingReason: engineeringReady ? 'ALL_BLOCKING_CONFIRMED' : (budgetExhausted ? 'MAX_QUESTIONS_REACHED_STILL_BLOCKED' : 'OPEN_BLOCKING_NODES'),
  };
}

export function compileSpecification(graph) {
  const readiness = assessReadiness(graph);
  if (!readiness.engineeringReady) {
    throw new Error(`Cannot compile specification: ${readiness.classification} (${readiness.stoppingReason})`);
  }
  graph.compiledStale = false;
  const lines = [`# Engineering Specification`, `Intent: ${graph.rawIntent}`, `Domain: ${graph.domain}`, ``, `## Confirmed Requirements`];
  for (const n of graph.nodes) {
    lines.push(`- ${n.nodeId}: ${n.value} [${n.status}]`);
  }
  return { readiness, markdown: lines.join('\n') };
}
