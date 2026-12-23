import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

// Phase 7, Stage 7.1, Milestone A — Architectural Utilization & Operational Baseline Harness
// Read-only inspection of repository modules + isolated temporary operational baseline runs.
// Zero production code changes. Zero sibling repository access.

const repoRoot = path.resolve(process.cwd());
const outDir = path.join(repoRoot, 'docs', 'phase7', 'stage7.1-milestone-a');
fs.mkdirSync(outDir, { recursive: true });

function listFiles(dir, exts) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => exts.some((e) => f.endsWith(e)))
    .sort();
}

function buildCapabilityCensus() {
  const mcpDist = listFiles(path.join(repoRoot, 'mcp-server', 'dist'), ['.js']);
  const govMods = listFiles(path.join(repoRoot, 'src', 'governance'), ['.mjs']).filter(
    (f) => !f.startsWith('test-')
  );
  const govTests = listFiles(path.join(repoRoot, 'src', 'governance'), ['.mjs']).filter((f) =>
    f.startsWith('test-')
  );

  // Extract registered MCP tool count heuristically from mcp-server/src/index.ts
  let registeredToolNames = [];
  const indexTs = path.join(repoRoot, 'mcp-server', 'src', 'index.ts');
  if (fs.existsSync(indexTs)) {
    const src = fs.readFileSync(indexTs, 'utf8');
    const matches = [...src.matchAll(/name:\s*['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]);
    registeredToolNames = [...new Set(matches)].sort();
  }

  return {
    schema: 'vibegraph.phase7.s71.ma.capability-census.v1',
    nodeVersion: process.version,
    mcpDistModules: mcpDist,
    mcpDistCount: mcpDist.length,
    governanceModules: govMods,
    governanceModuleCount: govMods.length,
    governanceTestScripts: govTests,
    governanceTestCount: govTests.length,
    detectedToolNameCountInIndexTs: registeredToolNames.length,
    detectedToolNamesSample: registeredToolNames.slice(0, 20),
    note: 'Implemented, callable, tested, utilized, and independently qualified are distinct classifications.',
  };
}

function buildUtilizationRegister() {
  return {
    schema: 'vibegraph.phase7.s71.ma.utilization-register.v1',
    capabilities: [
      { id: 'CAP-01', area: 'MCP Enforcement & Task Contracts', path: 'mcp-server/dist/enforcement.js', implemented: true, callable: true, tested: true, practicallyUtilized: true, independentlyQualified: 'ACCEPTED_BOUNDED' },
      { id: 'CAP-02', area: 'Scoped Evidence Validity (Stage 5.1)', path: 'mcp-server/dist/enforcement.js#evaluateScopedEvidence', implemented: true, callable: true, tested: true, practicallyUtilized: 'LIMITED', independentlyQualified: 'ACCEPTED_BOUNDED' },
      { id: 'CAP-03', area: 'Engineering Dependency Graph (Stage 5.2)', path: 'mcp-server/dist/dependency-graph.js', implemented: true, callable: true, tested: true, practicallyUtilized: 'RESEARCH_AND_ADVISORY', independentlyQualified: 'ACCEPTED_BOUNDED_ADVISORY_ONLY' },
      { id: 'CAP-04', area: 'Adaptive Verification Planner (Stage 5.3)', path: 'mcp-server/dist/verification-planner.js', implemented: true, callable: true, tested: true, practicallyUtilized: 'RESEARCH_AND_ADVISORY', independentlyQualified: 'ACCEPTED_BOUNDED_ADVISORY_ONLY' },
      { id: 'CAP-05', area: 'Operational Continuity (Stage 5.4)', path: 'mcp-server/dist/enforcement.js#beginVerificationOperation', implemented: true, callable: true, tested: true, practicallyUtilized: 'LIMITED', independentlyQualified: 'ACCEPTED_WITH_DOCUMENTED_QUALIFICATIONS' },
      { id: 'CAP-06', area: 'Independent Authority (Phase 4.5 / Stage 5.5)', path: 'src/governance/independent-authority.mjs', implemented: true, callable: true, tested: true, practicallyUtilized: 'OPTIONAL_POLICY', independentlyQualified: 'ACCEPTED_BOUNDED' },
      { id: 'CAP-07', area: 'Authenticated State & Trusted Recovery (Phase 4.3-4.4)', path: 'src/governance/authenticated-state.mjs', implemented: true, callable: true, tested: true, practicallyUtilized: 'OPTIONAL_POLICY', independentlyQualified: 'ACCEPTED_BOUNDED' },
      { id: 'CAP-08', area: 'Recursive Governance (Phase 4.6)', path: 'src/governance/recursive-governance.mjs', implemented: true, callable: true, tested: true, practicallyUtilized: 'RESEARCH_ONLY', independentlyQualified: 'ACCEPTED_BOUNDED' },
      { id: 'CAP-09', area: 'Epistemic Governance (Phase 6)', path: 'docs/phase6/', implemented: false, callable: false, tested: true, practicallyUtilized: 'OPTIONAL_CONVENTION_ONLY', independentlyQualified: 'ACCEPTED_BOUNDED_RESEARCH_PROGRAMME' },
    ],
  };
}

async function runIsolatedBaselines() {
  const enforcement = await import(pathToFileURL(path.join(repoRoot, 'mcp-server', 'dist', 'enforcement.js')).href);
  const depGraph = await import(pathToFileURL(path.join(repoRoot, 'mcp-server', 'dist', 'dependency-graph.js')).href);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p7-s71-'));
  const runs = [];
  try {
    fs.writeFileSync(path.join(tmp, 'a.mjs'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(tmp, 'b.mjs'), 'export const b = 2;\n');

    // Baseline 1: Scoped evidence evaluation
    const rss0 = process.memoryUsage().rss;
    const t0 = performance.now();
    const scoped = enforcement.evaluateScopedEvidence(tmp, { inputs: ['a.mjs'] });
    runs.push({
      id: 'OB-01-SCOPED-EVAL',
      success: scoped?.supported === true && typeof scoped?.scopedDigest === 'string',
      elapsedMs: +(performance.now() - t0).toFixed(4),
      rssDeltaBytes: process.memoryUsage().rss - rss0,
      storageBytesWritten: 0,
      manualInterventionRequired: false,
      unavailableMetrics: ['totalProcessTreeCpu', 'aiTokenConsumption'],
    });

    // Baseline 2: Dependency graph construction
    const rss1 = process.memoryUsage().rss;
    const t1 = performance.now();
    const g = depGraph.buildDependencyGraph({
      nodes: [
        { id: 'src:a', kind: 'source_file', label: 'a.mjs' },
        { id: 'gate:a', kind: 'verification_gate', label: 'check-a' },
      ],
      edges: [{ from: 'src:a', to: 'gate:a', type: 'verified_by', certainty: 'CERTAIN' }],
    });
    runs.push({
      id: 'OB-02-DEP-GRAPH',
      success: Boolean(g?.graphDigest),
      elapsedMs: +(performance.now() - t1).toFixed(4),
      rssDeltaBytes: process.memoryUsage().rss - rss1,
      storageBytesWritten: 0,
      manualInterventionRequired: false,
      unavailableMetrics: ['totalProcessTreeCpu', 'aiTokenConsumption'],
    });

    // Baseline 3: Operation marker persistence & Map readback
    const rss2 = process.memoryUsage().rss;
    const t2 = performance.now();
    enforcement.beginVerificationOperation(tmp, { taskId: 'P7-TASK', gateId: 'gate:a', command: 'node a.mjs' });
    const inFlight = enforcement.getInFlightOperations(tmp, 'P7-TASK');
    const isMap = inFlight instanceof Map;
    runs.push({
      id: 'OB-03-OP-MARKER',
      success: isMap && inFlight.size >= 1,
      elapsedMs: +(performance.now() - t2).toFixed(4),
      rssDeltaBytes: process.memoryUsage().rss - rss2,
      storageBytesWritten: 'UNAVAILABLE_EXACT_BYTES',
      manualInterventionRequired: false,
      unavailableMetrics: ['totalProcessTreeCpu', 'aiTokenConsumption'],
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  return {
    schema: 'vibegraph.phase7.s71.ma.operational-baseline.v1',
    nodeVersion: process.version,
    allSucceeded: runs.every((r) => r.success),
    runs,
  };
}

const census = buildCapabilityCensus();
const util = buildUtilizationRegister();
const baseline = await runIsolatedBaselines();

fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_ARCHITECTURAL_CAPABILITY_CENSUS.json'), JSON.stringify(census, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_OPERATIONAL_UTILIZATION_REGISTER.json'), JSON.stringify(util, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_OPERATIONAL_BASELINE_RESULTS.json'), JSON.stringify(baseline, null, 2));

console.log(
  `P7_S71_MA_DONE DIST=${census.mcpDistCount} GOV_MODS=${census.governanceModuleCount} GOV_TESTS=${census.governanceTestCount} ` +
  `TOOLS_IN_INDEX=${census.detectedToolNameCountInIndexTs} BASELINES_OK=${baseline.allSucceeded}`
);
