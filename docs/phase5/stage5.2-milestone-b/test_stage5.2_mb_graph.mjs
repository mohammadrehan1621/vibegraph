import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildDependencyGraph, analyzeDependencyImpact } from '../../../mcp-server/dist/dependency-graph.js';

function sha256File(p) {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

const baseNodes = [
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

const baseEdges = [
  { from: 'req:REQ-SYNC', to: 'gate:g-sync', type: 'verified_by', certainty: 'CERTAIN' },
  { from: 'req:REQ-EXPORT', to: 'gate:g-export', type: 'verified_by', certainty: 'CERTAIN' },
  { from: 'req:REQ-UI', to: 'gate:g-ui', type: 'verified_by', certainty: 'CERTAIN' },
  { from: 'gate:g-sync', to: 'file:src/core/sync.mjs', type: 'covers', certainty: 'CERTAIN' },
  { from: 'gate:g-export', to: 'file:src/core/export.mjs', type: 'covers', certainty: 'CERTAIN' },
  { from: 'gate:g-ui', to: 'file:src/ui/theme.mjs', type: 'covers', certainty: 'CERTAIN' },
  { from: 'file:src/core/sync.mjs', to: 'file:src/shared/hash.mjs', type: 'imports', certainty: 'CERTAIN' },
  { from: 'file:src/core/export.mjs', to: 'file:src/shared/hash.mjs', type: 'imports', certainty: 'CERTAIN' },
  { from: 'file:src/shared/hash.mjs', to: 'file:src/codec/codec.mjs', type: 'imports', certainty: 'CERTAIN' },
  { from: 'file:src/cycle/a.mjs', to: 'file:src/cycle/b.mjs', type: 'imports', certainty: 'CERTAIN' },
  { from: 'file:src/cycle/b.mjs', to: 'file:src/cycle/a.mjs', type: 'imports', certainty: 'CERTAIN' },
  { from: 'gate:g-export', to: 'file:src/cycle/a.mjs', type: 'covers', certainty: 'CERTAIN' },
  { from: 'file:src/core/export.mjs', to: 'dyn:dynamic-loader', type: 'dynamic_import', certainty: 'UNCERTAIN' },
  { from: 'gate:g-sync', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
  { from: 'gate:g-export', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
  { from: 'gate:g-ui', to: 'cfg:package.json', type: 'configured_by', certainty: 'CERTAIN' },
];

const g1 = buildDependencyGraph({ nodes: baseNodes, edges: baseEdges });
const g2 = buildDependencyGraph({ nodes: [...baseNodes].reverse(), edges: [...baseEdges].reverse() });

const cases = [];

// 1. S52-01 / A52-IR-004: Canonical graphDigest invariant under input permutation
assert.equal(g1.graphDigest, g2.graphDigest);
cases.push({ id: 'MB52-01_deterministic_digest_permutation', pass: true, graphDigest: g1.graphDigest });

// 2. Original 7 Milestone A scenarios
const sSync = analyzeDependencyImpact(g1, 'file:src/core/sync.mjs');
assert.deepEqual(sSync.affectedGates.map((x) => x.id), ['gate:g-sync']);
assert.equal(sSync.cycleDetected, false);

const sCodec = analyzeDependencyImpact(g1, 'file:src/codec/codec.mjs');
assert.deepEqual(sCodec.affectedGates.map((x) => x.id), ['gate:g-export', 'gate:g-sync']);
assert.deepEqual(sCodec.affectedRequirements, ['req:REQ-EXPORT', 'req:REQ-SYNC']);
assert.equal(sCodec.cycleDetected, false);

const sUi = analyzeDependencyImpact(g1, 'file:src/ui/theme.mjs');
assert.deepEqual(sUi.affectedGates.map((x) => x.id), ['gate:g-ui']);

const sCycle = analyzeDependencyImpact(g1, 'file:src/cycle/b.mjs');
assert.equal(sCycle.cycleDetected, true);
assert.deepEqual(sCycle.affectedGates.map((x) => x.id), ['gate:g-export']);

const sDyn = analyzeDependencyImpact(g1, 'dyn:dynamic-loader');
assert.equal(sDyn.affectedGates[0].mode, 'REQUALIFY_CONSERVATIVE');

const sCfg = analyzeDependencyImpact(g1, 'cfg:package.json');
assert.equal(sCfg.affectedGates.length, 3);

const sDoc = analyzeDependencyImpact(g1, 'file:docs/NOTES.md');
assert.equal(sDoc.affectedGates.length, 0);
cases.push({ id: 'MB52-02_original_7_scenarios', pass: true });

// 3. A52-IR-001: Converging acyclic diamond DAG is NOT classified as a cycle
const diamond = buildDependencyGraph({
  nodes: [
    { id: 'f:leaf', kind: 'source_file' },
    { id: 'f:left', kind: 'source_file' },
    { id: 'f:right', kind: 'source_file' },
    { id: 'gate:top', kind: 'verification_gate' },
  ],
  edges: [
    { from: 'f:left', to: 'f:leaf', type: 'imports', certainty: 'CERTAIN' },
    { from: 'f:right', to: 'f:leaf', type: 'imports', certainty: 'CERTAIN' },
    { from: 'gate:top', to: 'f:left', type: 'covers', certainty: 'CERTAIN' },
    { from: 'gate:top', to: 'f:right', type: 'covers', certainty: 'CERTAIN' },
  ],
});
const dRes = analyzeDependencyImpact(diamond, 'f:leaf');
assert.equal(dRes.cycleDetected, false, 'Diamond DAG must NOT be classified as a cycle');
assert.deepEqual(dRes.affectedGates.map((x) => x.id), ['gate:top']);
cases.push({ id: 'MB52-03_diamond_dag_not_cycle', pass: true, cycleDetected: dRes.cycleDetected });

// 4. A52-IR-002: Multiple paths (one CERTAIN, one UNCERTAIN) always yield REQUALIFY_CONSERVATIVE regardless of edge order
const multiEdges = [
  { from: 'f:mid-certain', to: 'f:leaf', type: 'imports', certainty: 'CERTAIN' },
  { from: 'gate:top', to: 'f:mid-certain', type: 'covers', certainty: 'CERTAIN' },
  { from: 'f:mid-uncertain', to: 'f:leaf', type: 'dynamic_import', certainty: 'UNCERTAIN' },
  { from: 'gate:top', to: 'f:mid-uncertain', type: 'covers', certainty: 'CERTAIN' },
];
const multiNodes = [
  { id: 'f:leaf', kind: 'source_file' },
  { id: 'f:mid-certain', kind: 'source_file' },
  { id: 'f:mid-uncertain', kind: 'source_file' },
  { id: 'gate:top', kind: 'verification_gate' },
];
const mg1 = buildDependencyGraph({ nodes: multiNodes, edges: multiEdges });
const mg2 = buildDependencyGraph({ nodes: multiNodes, edges: [...multiEdges].reverse() });
const mr1 = analyzeDependencyImpact(mg1, 'f:leaf');
const mr2 = analyzeDependencyImpact(mg2, 'f:leaf');
assert.equal(mr1.affectedGates[0].mode, 'REQUALIFY_CONSERVATIVE');
assert.equal(mr2.affectedGates[0].mode, 'REQUALIFY_CONSERVATIVE');
assert.equal(mr1.affectedGates[0].uncertain, true);
assert.equal(mr2.affectedGates[0].uncertain, true);
cases.push({ id: 'MB52-04_order_independent_uncertainty_reconciliation', pass: true, mode1: mr1.affectedGates[0].mode, mode2: mr2.affectedGates[0].mode });

// 5. A52-IR-003: Unknown node triggers conservative fallback flagging all gates
const unk = analyzeDependencyImpact(g1, 'file:src/unknown/mystery.mjs');
assert.equal(unk.status, 'UNKNOWN_NODE');
assert.equal(unk.conservativeFallback, true);
assert.equal(unk.affectedGates.length, 3);
assert.ok(unk.affectedGates.every((x) => x.mode === 'REQUALIFY_CONSERVATIVE'));
cases.push({ id: 'MB52-05_unknown_node_conservative_fallback', pass: true, affectedCount: unk.affectedGates.length });

// 6. A52-IR-003: Reject duplicate node, duplicate edge, and dangling edge
assert.throws(() => buildDependencyGraph({ nodes: [{ id: 'a', kind: 'source_file' }, { id: 'a', kind: 'source_file' }], edges: [] }), /Duplicate graph node/);
assert.throws(() => buildDependencyGraph({
  nodes: [{ id: 'a', kind: 'source_file' }, { id: 'b', kind: 'source_file' }],
  edges: [
    { from: 'a', to: 'b', type: 'imports', certainty: 'CERTAIN' },
    { from: 'a', to: 'b', type: 'imports', certainty: 'CERTAIN' },
  ],
}), /Duplicate graph edge/);
assert.throws(() => buildDependencyGraph({
  nodes: [{ id: 'a', kind: 'source_file' }],
  edges: [{ from: 'a', to: 'missing', type: 'imports', certainty: 'CERTAIN' }],
}), /unknown target node/);
cases.push({ id: 'MB52-06_reject_invalid_duplicate_dangling', pass: true });

const modPath = path.resolve('mcp-server/dist/dependency-graph.js');
const report = {
  suite: 'VG-S52-MB-DEPENDENCY-GRAPH',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: execSync('git rev-parse HEAD').toString('utf8').trim(),
  modulePath: 'mcp-server/dist/dependency-graph.js',
  moduleSha256: sha256File(modPath),
  totalCases: cases.length,
  passedCases: cases.filter((c) => c.pass).length,
  cases,
};

console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.2-milestone-b/MB52_QUALIFICATION_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
