export const NODE_STATUSES = ['CONFIRMED', 'INFERRED', 'RECOMMENDED', 'UNRESOLVED', 'REJECTED', 'STALE'];

function isUnsupportedDomain(intent) {
  const lower = String(intent || '').toLowerCase();
  return !/e-?commerce|shop|store|checkout|cart|portfolio|personal|resume|showcase|business|agency|company|saas|landing|website|web\s*app|site/.test(lower);
}

export function decomposeIntent(rawIntent, { provider = 'deterministic-rules', domainPackage = null } = {}) {
  if (typeof rawIntent !== 'string' || !rawIntent.trim()) throw new Error('Intent must be a non-empty string');
  const lower = rawIntent.toLowerCase();
  const isEcommerce = /e-?commerce|shop|store|checkout|cart/.test(lower);
  const isPortfolio = /portfolio|personal|resume|showcase/.test(lower);
  const isBusiness = /business|agency|company|saas|landing/.test(lower);
  const isWebsite = isEcommerce || isPortfolio || isBusiness || /website|web\s*app|site/.test(lower);

  const nodes = [
    {
      nodeId: 'req-objective',
      category: 'objective',
      description: rawIntent.trim(),
      source: provider,
      status: 'CONFIRMED',
      dependsOn: [],
      blocking: true,
      value: rawIntent.trim(),
    },
    {
      nodeId: 'q-site-type',
      category: 'architecture',
      description: 'Primary website category (portfolio, business, e-commerce)',
      source: provider,
      status: isEcommerce || isPortfolio || isBusiness ? 'INFERRED' : 'UNRESOLVED',
      dependsOn: ['req-objective'],
      blocking: true,
      value: isEcommerce ? 'e-commerce' : isPortfolio ? 'portfolio' : isBusiness ? 'business' : null,
      options: ['portfolio', 'business', 'e-commerce'],
    },
    {
      nodeId: 'q-auth-payments',
      category: 'security',
      description: 'Authentication & payment compliance requirements',
      source: provider,
      status: isEcommerce ? 'RECOMMENDED' : 'UNRESOLVED',
      dependsOn: ['q-site-type'],
      blocking: isEcommerce,
      value: isEcommerce ? 'PCI-DSS / Stripe Checkout + OAuth2' : null,
      options: ['None (static)', 'OAuth2 only', 'PCI-DSS / Stripe Checkout + OAuth2'],
    },
    {
      nodeId: 'q-hosting',
      category: 'infrastructure',
      description: 'Deployment target & edge caching',
      source: provider,
      status: 'RECOMMENDED',
      dependsOn: ['q-site-type'],
      blocking: false,
      value: 'Cloudflare Pages / Static Edge',
      options: ['Cloudflare Pages / Static Edge', 'Node.js Container', 'Self-hosted'],
    },
  ];

  if (!isWebsite) {
    nodes.push({
      nodeId: 'q-domain-expert',
      category: 'domain-compliance',
      description: domainPackage
        ? `Unfamiliar domain (${domainPackage.domainId}) — untrusted external data requires human expert review`
        : 'Unfamiliar / non-website domain — rule-based website compiler cannot infer requirements without domain research',
      source: domainPackage ? `research-adapter:${domainPackage.domainId}` : 'capability-boundary',
      status: 'UNRESOLVED',
      dependsOn: ['req-objective'],
      blocking: true,
      value: null,
      untrustedData: Boolean(domainPackage),
      unsupportedDomain: !domainPackage,
    });
  }

  return {
    compilerVersion: 'cycle01-v1',
    provider,
    rawIntent: rawIntent.trim(),
    nodes,
    history: [{ action: 'DECOMPOSE', at: new Date().toISOString() }],
  };
}

export function detectCycle(nodes) {
  const adj = new Map(nodes.map((n) => [n.nodeId, n.dependsOn || []]));
  const state = new Map();
  const visit = (id) => {
    if (state.get(id) === 'visiting') return true;
    if (state.get(id) === 'visited') return false;
    state.set(id, 'visiting');
    for (const d of adj.get(id) || []) if (visit(d)) return true;
    state.set(id, 'visited');
    return false;
  };
  return nodes.some((n) => visit(n.nodeId));
}

export function answerNode(graph, nodeId, value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Value for '${nodeId}' must be non-empty`);
  const node = graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown node: ${nodeId}`);
  if (node.unsupportedDomain) throw new Error('Unsupported domain capability cannot be bypassed by manual confirmation');
  const trimmed = value.trim();
  if (Array.isArray(node.options) && !node.options.includes(trimmed)) {
    throw new Error(`Invalid option '${trimmed}' for '${nodeId}'. Allowed: ${node.options.join(', ')}`);
  }
  node.value = trimmed;
  node.status = 'CONFIRMED';
  if (nodeId === 'req-objective') {
    graph.rawIntent = trimmed;
    if (isUnsupportedDomain(trimmed)) {
      graph.domain = 'UNSUPPORTED_NON_WEBSITE';
      if (!graph.nodes.some((n) => n.nodeId === 'q-domain-expert')) {
        graph.nodes.push({
          nodeId: 'q-domain-expert',
          type: 'ASSUMPTION',
          label: 'Unsupported Domain Capability Boundary',
          value: 'Domain-specific engineering pack required before compilation',
          status: 'OPEN',
          dependsOn: ['req-objective'],
          blocking: true,
          unsupportedDomain: true,
        });
      }
    }
  }
  if (nodeId === 'q-site-type') {
    const pay = graph.nodes.find((n) => n.nodeId === 'q-auth-payments');
    if (pay) pay.blocking = trimmed === 'e-commerce';
  }
  graph.history.push({ action: 'ANSWER', nodeId, value: trimmed, at: new Date().toISOString() });
  return graph;
}

export function rejectNode(graph, nodeId) {
  const node = graph.nodes.find((n) => n.nodeId === nodeId);
  if (!node) throw new Error(`Unknown node: ${nodeId}`);
  node.status = 'REJECTED';
  graph.history.push({ action: 'REJECT', nodeId, at: new Date().toISOString() });
  return graph;
}

export function recalibrateOnChange(graph, nodeId, newValue) {
  if (detectCycle(graph.nodes)) throw new Error('Dependency cycle detected');
  answerNode(graph, nodeId, newValue);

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
  graph.history.push({ action: 'RECALIBRATE', trigger: nodeId, staleNodes: [...stale], at: new Date().toISOString() });
  return { graph, staleNodes: [...stale].sort() };
}

export function assessNecessity(graph, { maxQuestions = 10 } = {}) {
  if (!graph || !Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    return { engineeringReady: false, classification: 'BLOCKED_EMPTY_GRAPH', blockingOpen: [], stoppingReason: 'EMPTY_GRAPH' };
  }
  const ids = new Set(graph.nodes.map((n) => n.nodeId));
  for (const n of graph.nodes) {
    for (const d of n.dependsOn || []) {
      if (!ids.has(d)) return { engineeringReady: false, classification: 'BLOCKED_MISSING_DEPENDENCY', blockingOpen: [n.nodeId], stoppingReason: `UNKNOWN_DEP:${d}` };
    }
  }
  if (detectCycle(graph.nodes)) {
    return { engineeringReady: false, classification: 'BLOCKED_DEPENDENCY_CYCLE', blockingOpen: [], stoppingReason: 'DEPENDENCY_CYCLE' };
  }
  const siteType = graph.nodes.find((n) => n.nodeId === 'q-site-type');
  const pay = graph.nodes.find((n) => n.nodeId === 'q-auth-payments');
  if (siteType?.value === 'e-commerce' && pay?.status === 'CONFIRMED' && (pay?.value === 'None (static)' || pay?.value === 'OAuth2 only')) {
    return { engineeringReady: false, classification: 'BLOCKED_CONTRADICTION', blockingOpen: ['q-auth-payments'], stoppingReason: 'CONTRADICTION_DETECTED' };
  }
  const blockingOpen = graph.nodes.filter((n) => (n.blocking || n.status === 'STALE') && n.status !== 'CONFIRMED').map((n) => n.nodeId);
  const budgetExhausted = graph.nodes.length >= maxQuestions;
  const engineeringReady = blockingOpen.length === 0;
  return {
    engineeringReady,
    classification: engineeringReady ? 'ENGINEERING_READY' : 'BLOCKED_UNRESOLVED_REQUIREMENTS',
    blockingOpen,
    stoppingReason: engineeringReady ? 'ALL_BLOCKING_CONFIRMED' : budgetExhausted ? 'BUDGET_EXHAUSTED' : 'AWAITING_USER_DECISIONS',
  };
}

export function compileEngineeringPrompt(graph) {
  const nec = assessNecessity(graph);
  const confirmed = graph.nodes.filter((n) => n.status === 'CONFIRMED');
  const unresolved = graph.nodes.filter((n) => n.status !== 'CONFIRMED');
  const markdown = [
    `# VibeGraph Intent Studio — Engineering Specification`,
    `- **Classification**: ${nec.classification}`,
    `- **Objective**: ${graph.rawIntent}`,
    `## Confirmed Requirements`,
    ...confirmed.map((n) => `- [${n.nodeId}] (${n.category}): ${n.value}`),
    `## Unresolved / Stale / Inferred`,
    ...unresolved.map((n) => `- [${n.nodeId}] (${n.status}): ${n.description}`),
  ].join('\n');

  return {
    compilerVersion: graph.compilerVersion,
    classification: nec.classification,
    markdown,
    json: { rawIntent: graph.rawIntent, confirmed, unresolved, necessity: nec },
  };
}

export function importProjectJson(jsonStr) {
  let parsed;
  try {
    parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
  } catch {
    throw new Error('Invalid JSON format');
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
    throw new Error('Invalid project schema: nodes array must be non-empty');
  }
  const seen = new Set();
  for (const n of parsed.nodes) {
    if (!n || typeof n.nodeId !== 'string' || !n.nodeId.trim()) {
      throw new Error('Invalid node: missing nodeId');
    }
    if (seen.has(n.nodeId)) throw new Error(`Duplicate nodeId: ${n.nodeId}`);
    seen.add(n.nodeId);
  }
  for (const n of parsed.nodes) {
    for (const d of n.dependsOn || []) {
      if (!seen.has(d)) throw new Error(`Missing dependency '${d}' in node '${n.nodeId}'`);
    }
  }
  if (detectCycle(parsed.nodes)) throw new Error('Dependency cycle detected in imported project');
  if (parsed.domain === 'UNSUPPORTED_NON_WEBSITE' || (typeof parsed.rawIntent === 'string' && isUnsupportedDomain(parsed.rawIntent))) {
    if (!parsed.nodes.some((n) => n.unsupportedDomain && n.blocking)) {
      throw new Error('Unsupported domain project must retain blocking capability boundary');
    }
  }
  return {
    rawIntent: typeof parsed.rawIntent === 'string' ? parsed.rawIntent : '',
    domain: typeof parsed.domain === 'string' ? parsed.domain : 'WEBSITE_ENGINEERING',
    nodes: parsed.nodes,
    history: Array.isArray(parsed.history) ? parsed.history : [],
  };
}
