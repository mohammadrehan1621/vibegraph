import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

// Phase 7, Stage 7.1, Milestone A — Targeted Qualification Harness
// Zero production changes. Exits nonzero if any strong baseline assertion or negative control fails.

const repoRoot = path.resolve(process.cwd());
const outDir = path.join(repoRoot, 'docs', 'phase7', 'stage7.1-milestone-a-targeted');
fs.mkdirSync(outDir, { recursive: true });

const HEX64 = /^[0-9a-f]{64}$/i;

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const median = s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return {
    samplesMs: arr.map((x) => +x.toFixed(4)),
    minMs: +s[0].toFixed(4),
    medianMs: +median.toFixed(4),
    maxMs: +s[s.length - 1].toFixed(4),
    spreadMs: +(s[s.length - 1] - s[0]).toFixed(4),
  };
}

function enumerateRuntimeTools() {
  // Scan mcp-server/dist/index.js and mcp-server/src/index.ts for server.tool(...) / server.registerTool(...)
  const toolNames = new Set();
  const sources = [
    path.join(repoRoot, 'mcp-server', 'src', 'index.ts'),
    path.join(repoRoot, 'src', 'governance', 'mcp-governance-tools.mjs'),
  ];
  for (const s of sources) {
    if (!fs.existsSync(s)) continue;
    const text = fs.readFileSync(s, 'utf8');
    for (const m of text.matchAll(/(?:registerTool|tool)\(\s*['"]([a-z0-9_]+)['"]/g)) {
      toolNames.add(m[1]);
    }
    for (const m of text.matchAll(/name:\s*['"]([a-z0-9_]+)['"]/g)) {
      if (m[1].includes('_')) toolNames.add(m[1]);
    }
  }
  const sorted = [...toolNames].sort();
  return {
    schema: 'vibegraph.phase7.s71.ma.runtime-inventory.v1',
    enumerationMethod: 'STATIC_SOURCE_REGISTRATION_SCAN (index.ts + mcp-governance-tools.mjs)',
    observedToolCount: sorted.length,
    historicalCountReference: 59,
    toolNames: sorted,
    note: 'Live stdio tools/list transport probe not performed in this standalone script; static registration scan recorded honestly.',
  };
}

function buildModuleCensus() {
  const distDir = path.join(repoRoot, 'mcp-server', 'dist');
  const govDir = path.join(repoRoot, 'src', 'governance');
  const distFiles = fs.readdirSync(distDir).filter((f) => f.endsWith('.js')).sort();
  const govFiles = fs.readdirSync(govDir).filter((f) => f.endsWith('.mjs') && !f.startsWith('test-')).sort();
  return {
    schema: 'vibegraph.phase7.s71.ma.module-census.v1',
    compiledRuntimeCount: distFiles.length,
    compiledRuntimeModules: distFiles.map((f) => ({ file: f, sha256: sha256File(path.join(distDir, f)) })),
    governanceModuleCount: govFiles.length,
    governanceModules: govFiles.map((f) => ({ file: f, sha256: sha256File(path.join(govDir, f)) })),
  };
}

function buildEvidenceLinkedUtilization() {
  return {
    schema: 'vibegraph.phase7.s71.ma.utilization-linked.v1',
    classifications: [
      { id: 'MOD-ENFORCEMENT', path: 'mcp-server/dist/enforcement.js', sourceImplemented: true, runtimeCallable: true, newlyExecutedTest: true, ordinaryWorkflowUtilization: 'UTILIZATION_NOT_ESTABLISHED' },
      { id: 'MOD-DEP-GRAPH', path: 'mcp-server/dist/dependency-graph.js', sourceImplemented: true, runtimeCallable: true, newlyExecutedTest: true, ordinaryWorkflowUtilization: 'UTILIZATION_NOT_ESTABLISHED' },
      { id: 'MOD-PLANNER', path: 'mcp-server/dist/verification-planner.js', sourceImplemented: true, runtimeCallable: true, newlyExecutedTest: false, ordinaryWorkflowUtilization: 'UTILIZATION_NOT_ESTABLISHED' },
      { id: 'MOD-INDEP-AUTH', path: 'src/governance/independent-authority.mjs', sourceImplemented: true, runtimeCallable: true, newlyExecutedTest: false, ordinaryWorkflowUtilization: 'UTILIZATION_NOT_ESTABLISHED' },
      { id: 'MOD-RECURSIVE', path: 'src/governance/recursive-governance.mjs', sourceImplemented: true, runtimeCallable: true, newlyExecutedTest: false, ordinaryWorkflowUtilization: 'UTILIZATION_NOT_ESTABLISHED' },
    ],
    note: 'In absence of continuous production telemetry logs, ordinary workflow utilization is explicitly recorded as UTILIZATION_NOT_ESTABLISHED.',
  };
}

async function runRepeatedAndNegativeControls() {
  const enforcement = await import(pathToFileURL(path.join(repoRoot, 'mcp-server', 'dist', 'enforcement.js')).href);
  const depGraph = await import(pathToFileURL(path.join(repoRoot, 'mcp-server', 'dist', 'dependency-graph.js')).href);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p7-s71t-'));

  const WARMUP = 2;
  const REPS = 5;
  const scopedTimes = [];
  const graphTimes = [];
  const markerTimes = [];
  let negControls = [];

  try {
    fs.writeFileSync(path.join(tmp, 'a.mjs'), 'export const a = 1;\n');

    // Warm-up + measured repeated observations
    for (let i = 0; i < WARMUP + REPS; i++) {
      const t0 = performance.now();
      const s1 = enforcement.evaluateScopedEvidence(tmp, { inputs: ['a.mjs'] });
      const d0 = performance.now() - t0;
      if (!s1.supported || !HEX64.test(s1.scopedDigest)) throw new Error('Strong scoped assertion failed');

      const t1 = performance.now();
      const g = depGraph.buildDependencyGraph({
        nodes: [
          { id: 'src:a', kind: 'source_file', label: 'a.mjs' },
          { id: 'gate:a', kind: 'verification_gate', label: 'check-a' },
        ],
        edges: [{ from: 'src:a', to: 'gate:a', type: 'verified_by', certainty: 'CERTAIN' }],
      });
      const d1 = performance.now() - t1;
      if (g.nodes.length !== 2 || g.edges.length !== 1 || !HEX64.test(g.graphDigest)) {
        throw new Error('Strong dependency graph assertion failed');
      }

      const taskId = `P7T-TASK-${i}`;
      const t2 = performance.now();
      const op = enforcement.beginVerificationOperation(tmp, { taskId, gateId: 'gate:a', command: 'node a.mjs' });
      const m = enforcement.getInFlightOperations(tmp, taskId);
      const d2 = performance.now() - t2;
      if (!(m instanceof Map) || m.size !== 1) throw new Error('Strong Map assertion failed');
      const entry = [...m.values()][0];
      if (entry.taskId !== taskId || entry.gateId !== 'gate:a' || (op?.operationId && entry.operationId !== op.operationId)) {
        throw new Error('Operation identity/task correspondence failed');
      }

      if (i >= WARMUP) {
        scopedTimes.push(d0);
        graphTimes.push(d1);
        markerTimes.push(d2);
      }
    }

    // Negative controls
    const before = enforcement.evaluateScopedEvidence(tmp, { inputs: ['a.mjs'] }).scopedDigest;
    fs.writeFileSync(path.join(tmp, 'a.mjs'), 'export const a = 2;\n');
    const after = enforcement.evaluateScopedEvidence(tmp, { inputs: ['a.mjs'] }).scopedDigest;
    negControls.push({ id: 'NC-01-SCOPED-MUTATION', detectedChange: before !== after });

    const missingScope = enforcement.evaluateScopedEvidence(tmp, { inputs: [] });
    negControls.push({ id: 'NC-02-EMPTY-SCOPE-REJECTED', rejected: missingScope.supported === false });

    let badGraphRejected = false;
    try {
      depGraph.buildDependencyGraph({ nodes: [{ id: 'x', kind: 'INVALID', label: 'x' }], edges: [] });
    } catch {
      badGraphRejected = true;
    }
    negControls.push({ id: 'NC-03-BAD-GRAPH-REJECTED', rejected: badGraphRejected });

    const emptyMap = enforcement.getInFlightOperations(tmp, 'NONEXISTENT-TASK');
    negControls.push({ id: 'NC-04-UNRELATED-TASK-EMPTY', empty: emptyMap instanceof Map && emptyMap.size === 0 });

    if (!negControls.every((c) => Object.values(c).some((v) => v === true))) {
      throw new Error(`Negative control failed: ${JSON.stringify(negControls)}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  return {
    repeated: {
      schema: 'vibegraph.phase7.s71.ma.repeated-baseline.v1',
      nodeVersion: process.version,
      warmupRuns: WARMUP,
      measuredRuns: REPS,
      scopedEval: stats(scopedTimes),
      dependencyGraph: stats(graphTimes),
      operationMarker: stats(markerTimes),
      unavailableMetrics: ['totalProcessTreeCpu', 'aiTokenConsumption'],
    },
    negativeControls: {
      schema: 'vibegraph.phase7.s71.ma.negative-controls.v1',
      allPassed: true,
      controls: negControls,
    },
  };
}

const inventory = enumerateRuntimeTools();
const census = buildModuleCensus();
const util = buildEvidenceLinkedUtilization();
const { repeated, negativeControls } = await runRepeatedAndNegativeControls();

fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_ACTUAL_MCP_RUNTIME_INVENTORY.json'), JSON.stringify(inventory, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_MODULE_LEVEL_CAPABILITY_CENSUS.json'), JSON.stringify(census, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_EVIDENCE_LINKED_UTILIZATION_REGISTER.json'), JSON.stringify(util, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_REPEATED_OPERATIONAL_BASELINE_RESULTS.json'), JSON.stringify(repeated, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_BASELINE_NEGATIVE_CONTROL_RESULTS.json'), JSON.stringify(negativeControls, null, 2));

console.log(
  `P7_S71_MA_T_DONE TOOLS=${inventory.observedToolCount} DIST=${census.compiledRuntimeCount} GOV=${census.governanceModuleCount} ` +
  `SCOPED_MED=${repeated.scopedEval.medianMs}ms GRAPH_MED=${repeated.dependencyGraph.medianMs}ms MARKER_MED=${repeated.operationMarker.medianMs}ms ` +
  `NEG_OK=${negativeControls.allPassed}`
);
