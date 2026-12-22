import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';

// Lightweight in-memory prototype strictly for Stage 5.2 Milestone A empirical comparison.
// Not production code.
function buildPrototypeGraph() {
  const nodes = [
    { id: 'req:REQ-SYNC', kind: 'requirement' },
    { id: 'req:REQ-EXPORT', kind: 'requirement' },
    { id: 'req:REQ-UI', kind: 'requirement' },
    { id: 'gate:g-sync', kind: 'verification_gate' },
    { id: 'gate:g-export', kind: 'verification_gate' },
    { id: 'gate:g-ui', kind: 'verification_gate' },
    { id: 'file:src/core/sync.mjs', kind: 'source_file' },
    { id: 'file:src/core/export.mjs', kind: 'source_file' },
    { id: 'file:src/shared/hash.mjs', kind: 'source_file' },
    { id: 'file:src/codec/codec.mjs', kind: 'source_file' },
    { id: 'file:src/ui/theme.mjs', kind: 'source_file' },
    { id: 'file:src/cycle/a.mjs', kind: 'source_file' },
    { id: 'file:src/cycle/b.mjs', kind: 'source_file' },
    { id: 'file:docs/NOTES.md', kind: 'documentation' },
    { id: 'cfg:package.json', kind: 'config' },
    { id: 'dyn:dynamic-loader', kind: 'uncertain_boundary' },
  ];

  // edge: from -> to means "from depends on to"
  const edges = [
    { from: 'req:REQ-SYNC', to: 'gate:g-sync', type: 'verified_by', certainty: 'CERTAIN' },
    { from: 'req:REQ-EXPORT', to: 'gate:g-export', type: 'verified_by', certainty: 'CERTAIN' },
    { from: 'req:REQ-UI', to: 'gate:g-ui', type: 'verified_by', certainty: 'CERTAIN' },
    { from: 'gate:g-sync', to: 'file:src/core/sync.mjs', type: 'covers', certainty: 'CERTAIN' },
    { from: 'gate:g-export', to: 'file:src/core/export.mjs', type: 'covers', certainty: 'CERTAIN' },
    { from: 'gate:g-ui', to: 'file:src/ui/theme.mjs', type: 'covers', certainty: 'CERTAIN' },
    { from: 'file:src/core/sync.mjs', to: 'file:src/shared/hash.mjs', type: 'imports', certainty: 'CERTAIN' },
    { from: 'file:src/core/export.mjs', to: 'file:src/shared/hash.mjs', type: 'imports', certainty: 'CERTAIN' },
    { from: 'file:src/shared/hash.mjs', to: 'file:src/codec/codec.mjs', type: 'imports', certainty: 'CERTAIN' },
    // Cycle
    { from: 'file:src/cycle/a.mjs', to: 'file:src/cycle/b.mjs', type: 'imports', certainty: 'CERTAIN' },
    { from: 'file:src/cycle/b.mjs', to: 'file:src/cycle/a.mjs', type: 'imports', certainty: 'CERTAIN' },
    { from: 'gate:g-export', to: 'file:src/cycle/a.mjs', type: 'covers', certainty: 'CERTAIN' },
    // Uncertain dynamic dependency
    { from: 'file:src/core/export.mjs', to: 'dyn:dynamic-loader', type: 'dynamic_import', certainty: 'UNCERTAIN' },
    // Global config edges
    { from: 'gate:g-sync', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
    { from: 'gate:g-export', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
    { from: 'gate:g-ui', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
  ];

  return { nodes, edges };
}

function analyzeImpact(graph, changedNodeId) {
  const reverseAdj = new Map();
  for (const e of graph.edges) {
    if (!reverseAdj.has(e.to)) reverseAdj.set(e.to, []);
    reverseAdj.get(e.to).push({ target: e.from, type: e.type, certainty: e.certainty });
  }

  const visited = new Set([changedNodeId]);
  const queue = [{ id: changedNodeId, path: [changedNodeId], uncertain: false }];
  const affectedGates = new Map();
  const affectedRequirements = new Set();
  let cycleDetected = false;

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const edge of (reverseAdj.get(cur.id) || [])) {
      const nextUncertain = cur.uncertain || edge.certainty === 'UNCERTAIN';
      if (visited.has(edge.target)) {
        cycleDetected = true;
        continue;
      }
      visited.add(edge.target);
      const nextPath = [...cur.path, edge.target];
      if (edge.target.startsWith('gate:')) {
        affectedGates.set(edge.target, { path: nextPath, mode: nextUncertain ? 'REQUALIFY_CONSERVATIVE' : 'REQUALIFY_AFFECTED' });
      }
      if (edge.target.startsWith('req:')) {
        affectedRequirements.add(edge.target);
      }
      queue.push({ id: edge.target, path: nextPath, uncertain: nextUncertain });
    }
  }

  return {
    changedNodeId,
    affectedGates: Array.from(affectedGates.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([id, info]) => ({ id, ...info })),
    affectedRequirements: Array.from(affectedRequirements).sort(),
    cycleDetected,
  };
}

const g = buildPrototypeGraph();
const scenarios = [
  analyzeImpact(g, 'file:src/core/sync.mjs'),
  analyzeImpact(g, 'file:src/codec/codec.mjs'),
  analyzeImpact(g, 'file:src/ui/theme.mjs'),
  analyzeImpact(g, 'file:src/cycle/b.mjs'),
  analyzeImpact(g, 'dyn:dynamic-loader'),
  analyzeImpact(g, 'cfg:package.json'),
  analyzeImpact(g, 'file:docs/NOTES.md'),
];

// Sanity assertions
assert.deepEqual(scenarios[0].affectedGates.map((x) => x.id), ['gate:g-sync']);
assert.deepEqual(scenarios[1].affectedGates.map((x) => x.id), ['gate:g-export', 'gate:g-sync']);
assert.deepEqual(scenarios[2].affectedGates.map((x) => x.id), ['gate:g-ui']);
assert.equal(scenarios[3].cycleDetected, true);
assert.equal(scenarios[4].affectedGates[0].mode, 'REQUALIFY_CONSERVATIVE');
assert.equal(scenarios[5].affectedGates.length, 3);
assert.equal(scenarios[6].affectedGates.length, 0);

const report = {
  experimentId: 'VG-S52-MA-EMPIRICAL-001',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  graphStats: { nodeCount: g.nodes.length, edgeCount: g.edges.length },
  scenarios,
};

console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.2-milestone-a/EMPIRICAL_GRAPH_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
