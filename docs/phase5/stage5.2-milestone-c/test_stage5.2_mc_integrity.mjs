import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  GRAPH_LIMITS,
  buildDependencyGraph,
  analyzeDependencyImpact,
} from '../../../mcp-server/dist/dependency-graph.js';

function sha256File(p) {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

const checks = [];

// MC52-01 (B52-IR-001): Graph is frozen and forged/mutated graphDigest triggers DIGEST_MISMATCH conservative fallback
{
  const g = buildDependencyGraph({
    nodes: [
      { id: 'req:R1', kind: 'requirement' },
      { id: 'gate:G1', kind: 'verification_gate' },
      { id: 'file:a.mjs', kind: 'source_file' },
    ],
    edges: [
      { from: 'req:R1', to: 'gate:G1', type: 'verified_by', certainty: 'CERTAIN' },
      { from: 'gate:G1', to: 'file:a.mjs', type: 'covers', certainty: 'CERTAIN' },
    ],
  });
  assert.equal(Object.isFrozen(g), true);
  assert.equal(Object.isFrozen(g.nodes), true);
  assert.equal(Object.isFrozen(g.edges), true);

  const tampered = { ...g, graphDigest: '0'.repeat(64) };
  const res = analyzeDependencyImpact(tampered, 'file:a.mjs');
  assert.equal(res.status, 'DIGEST_MISMATCH');
  assert.equal(res.conservativeFallback, true);
  assert.equal(res.affectedGates[0].mode, 'REQUALIFY_CONSERVATIVE');
  assert.deepEqual(res.affectedRequirements, ['req:R1']);
  checks.push({ id: 'MC52-01_frozen_and_digest_mismatch_fallback', pass: true, status: res.status });
}

// MC52-02 (B52-IR-002): Changing a verification_gate or requirement node includes itself in impact results
{
  const g = buildDependencyGraph({
    nodes: [
      { id: 'req:R1', kind: 'requirement' },
      { id: 'gate:G1', kind: 'verification_gate' },
      { id: 'file:a.mjs', kind: 'source_file' },
    ],
    edges: [
      { from: 'req:R1', to: 'gate:G1', type: 'verified_by', certainty: 'CERTAIN' },
      { from: 'gate:G1', to: 'file:a.mjs', type: 'covers', certainty: 'CERTAIN' },
    ],
  });
  const gateRes = analyzeDependencyImpact(g, 'gate:G1');
  assert.deepEqual(gateRes.affectedGates.map((x) => x.id), ['gate:G1']);
  assert.deepEqual(gateRes.affectedGates[0].path, ['gate:G1']);
  assert.deepEqual(gateRes.affectedRequirements, ['req:R1']);

  const reqRes = analyzeDependencyImpact(g, 'req:R1');
  assert.deepEqual(reqRes.affectedGates, []);
  assert.deepEqual(reqRes.affectedRequirements, ['req:R1']);
  checks.push({ id: 'MC52-02_changed_gate_and_requirement_included', pass: true });
}

// MC52-03 (B52-IR-003): Depth limit triggers LIMIT_EXCEEDED conservative fallback without stack overflow
{
  const chainLen = GRAPH_LIMITS.MAX_TRAVERSAL_DEPTH + 5;
  const nodes = [];
  const edges = [];
  for (let i = 0; i < chainLen; i++) {
    nodes.push({ id: `file:n${i}.mjs`, kind: 'source_file' });
    if (i > 0) edges.push({ from: `file:n${i}.mjs`, to: `file:n${i - 1}.mjs`, type: 'imports', certainty: 'CERTAIN' });
  }
  nodes.push({ id: 'gate:top', kind: 'verification_gate' });
  edges.push({ from: 'gate:top', to: `file:n${chainLen - 1}.mjs`, type: 'covers', certainty: 'CERTAIN' });
  const g = buildDependencyGraph({ nodes, edges });
  const res = analyzeDependencyImpact(g, 'file:n0.mjs');
  assert.equal(res.status, 'LIMIT_EXCEEDED');
  assert.equal(res.conservativeFallback, true);
  assert.equal(res.affectedGates[0].mode, 'REQUALIFY_CONSERVATIVE');
  checks.push({ id: 'MC52-03_depth_limit_and_iterative_dfs', pass: true, chainLen, status: res.status });
}

// MC52-04 (B52-IR-004): Empty impact means no declared reverse dependents (advisoryOnly=true)
{
  const g = buildDependencyGraph({
    nodes: [
      { id: 'file:docs/NOTES.md', kind: 'documentation' },
      { id: 'gate:G1', kind: 'verification_gate' },
    ],
    edges: [],
  });
  const res = analyzeDependencyImpact(g, 'file:docs/NOTES.md');
  assert.equal(res.status, 'ANALYZED');
  assert.equal(res.advisoryOnly, true);
  assert.equal(res.conservativeFallback, false);
  assert.deepEqual(res.affectedGates, []);
  checks.push({ id: 'MC52-04_empty_impact_advisory_only', pass: true });
}

// MC52-05 (B52-IR-003): Oversized graph exceeding MAX_NODES rejected
{
  const nodes = Array.from({ length: GRAPH_LIMITS.MAX_NODES + 1 }, (_, i) => ({ id: `n:${i}`, kind: 'source_file' }));
  assert.throws(() => buildDependencyGraph({ nodes, edges: [] }), /MAX_NODES/);
  checks.push({ id: 'MC52-05_reject_oversized_graph', pass: true, maxNodes: GRAPH_LIMITS.MAX_NODES });
}

const modPath = path.resolve('mcp-server/dist/dependency-graph.js');
const report = {
  suite: 'VG-S52-MC-GRAPH-INTEGRITY',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  modulePath: 'mcp-server/dist/dependency-graph.js',
  moduleSha256: sha256File(modPath),
  limits: GRAPH_LIMITS,
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.2-milestone-c/MC52_INTEGRITY_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
