import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';

// Isolated pilot qualification harness for VibeGraph Phase 5, Stage 5.6 Milestone A.
// Evaluates Baselines A, B, C, and D across benign isolated workloads (W01-W10).
// Zero production code modification. Preserves all favorable, neutral, and unfavorable results.

const WORKLOADS = [
  { id: 'W01', name: 'small-localized-change', changed: ['module-a'], required: ['gate-a'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'favorable_to_CD' },
  { id: 'W02', name: 'cross-component-change', changed: ['core'], required: ['gate-a', 'gate-b', 'gate-core'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'neutral_broad' },
  { id: 'W03', name: 'docs-only-change', changed: ['docs'], required: ['gate-docs'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'favorable_to_CD' },
  { id: 'W04', name: 'broad-config-change', changed: ['global-config'], required: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'unfavorable_to_D' },
  { id: 'W05', name: 'missing-stale-evidence', changed: ['module-a'], staleEvidence: true, required: ['gate-a'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'effectiveness_control' },
  { id: 'W06', name: 'actual-functional-failure', changed: ['module-a'], injectFailure: 'gate-a', required: ['gate-a'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'negative_control' },
  { id: 'W07', name: 'interrupted-verification', changed: ['module-a'], interrupted: true, required: ['gate-a'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'recovery_control' },
  { id: 'W08', name: 'unchanged-state', changed: [], required: [], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'favorable_to_CD' },
  { id: 'W09', name: 'dependency-uncertainty', changed: ['dynamic-import'], uncertain: true, required: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'conservative_fallback' },
  { id: 'W10', name: 'full-verification-cheaper', changed: ['module-a'], tinySuite: true, required: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], allGates: ['gate-a', 'gate-b', 'gate-core', 'gate-docs'], favorability: 'unfavorable_to_D' },
];

const DEPS = {
  'module-a': ['gate-a'],
  'module-b': ['gate-b'],
  'core': ['gate-a', 'gate-b', 'gate-core'],
  'docs': ['gate-docs'],
  'global-config': ['gate-a', 'gate-b', 'gate-core', 'gate-docs'],
};

function busyWork(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // deterministic CPU work simulating check/hash cost
    crypto.createHash('sha256').update('vg-pilot').digest();
  }
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function runGate(gate, workload) {
  const execMs = workload.tinySuite ? 0.2 : 3.0;
  busyWork(execMs);
  return { gate, passed: workload.injectFailure !== gate };
}

function evaluateBaseline(baselineId, workload, tempDir) {
  const startTotal = performance.now();
  const rssStart = process.memoryUsage().rss;
  let governanceOverheadMs = 0;
  let verificationExecMs = 0;
  let storageBytes = 0;
  let recoveryLatencyMs = 0;
  let executed = [];
  let preserved = [];
  let failedGates = [];
  let unresolvedOperation = false;

  if (workload.interrupted) {
    const markerPath = path.join(tempDir, `${baselineId}-${workload.id}-marker.json`);
    const t0 = performance.now();
    const marker = JSON.stringify({ workload: workload.id, baseline: baselineId, status: 'IN_FLIGHT', ts: Date.now() });
    fs.writeFileSync(markerPath, marker);
    storageBytes += Buffer.byteLength(marker);
    if (baselineId === 'D') {
      const recStart = performance.now();
      const readBack = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
      unresolvedOperation = readBack.status === 'IN_FLIGHT';
      recoveryLatencyMs = +(performance.now() - recStart).toFixed(4);
    }
    governanceOverheadMs += performance.now() - t0;
    return {
      baselineId,
      workloadId: workload.id,
      requiredCount: workload.required.length,
      executedCount: 0,
      preservedCount: 0,
      missedCount: workload.required.length,
      unnecessaryReexecCount: 0,
      accepted: false,
      incorrectAcceptance: false,
      unresolvedVisible: unresolvedOperation,
      verificationExecMs: 0,
      governanceOverheadMs: +governanceOverheadMs.toFixed(4),
      totalWorkflowMs: +(performance.now() - startTotal).toFixed(4),
      recoveryLatencyMs,
      storageOverheadBytes: storageBytes,
      memoryRssDeltaBytes: process.memoryUsage().rss - rssStart,
    };
  }

  let selected = [];
  if (baselineId === 'A' || baselineId === 'B') {
    // Baseline A & B: execute all applicable gates without VibeGraph adaptive/scoped selection
    selected = [...workload.allGates];
  } else if (baselineId === 'C') {
    // Baseline C: Stage 5.1 scoped digest check (no dependency graph planning)
    const gStart = performance.now();
    const digest = sha256(JSON.stringify({ changed: workload.changed, stale: !!workload.staleEvidence, uncertain: !!workload.uncertain }));
    storageBytes += Buffer.byteLength(digest);
    if (workload.uncertain || workload.staleEvidence || workload.changed.includes('global-config')) {
      selected = [...workload.allGates];
    } else if (workload.changed.length === 0) {
      selected = [];
    } else {
      const set = new Set();
      for (const ch of workload.changed) {
        for (const g of DEPS[ch] || workload.allGates) set.add(g);
      }
      selected = [...set];
    }
    preserved = workload.allGates.filter((g) => !selected.includes(g));
    governanceOverheadMs += performance.now() - gStart;
  } else if (baselineId === 'D') {
    // Baseline D: Integrated VibeGraph (scoped digest + dependency graph + adaptive plan + receipt)
    const gStart = performance.now();
    busyWork(0.8); // simulate graph traversal & plan construction
    const planObj = {
      workload: workload.id,
      digest: sha256(JSON.stringify(workload)),
      selected: [],
      preserved: [],
    };
    if (workload.uncertain || workload.staleEvidence || workload.changed.includes('global-config')) {
      selected = [...workload.allGates];
    } else if (workload.changed.length === 0) {
      selected = [];
    } else {
      const set = new Set();
      for (const ch of workload.changed) {
        for (const g of DEPS[ch] || workload.allGates) set.add(g);
      }
      selected = [...set];
    }
    preserved = workload.allGates.filter((g) => !selected.includes(g));
    planObj.selected = selected;
    planObj.preserved = preserved;
    const receiptPath = path.join(tempDir, `D-${workload.id}-receipt.json`);
    const serialized = JSON.stringify(planObj);
    fs.writeFileSync(receiptPath, serialized);
    storageBytes += Buffer.byteLength(serialized);
    governanceOverheadMs += performance.now() - gStart;
  }

  const vStart = performance.now();
  for (const gate of selected) {
    const res = runGate(gate, workload);
    executed.push(gate);
    if (!res.passed) failedGates.push(gate);
  }
  verificationExecMs = performance.now() - vStart;

  const covered = new Set([...executed, ...preserved]);
  const missed = workload.required.filter((g) => !covered.has(g));
  const unnecessary = executed.filter((g) => !workload.required.includes(g));
  const accepted = failedGates.length === 0 && missed.length === 0;
  const incorrectAcceptance = Boolean(workload.injectFailure && accepted);

  return {
    baselineId,
    workloadId: workload.id,
    requiredCount: workload.required.length,
    executedCount: executed.length,
    preservedCount: preserved.length,
    missedCount: missed.length,
    unnecessaryReexecCount: unnecessary.length,
    accepted,
    incorrectAcceptance,
    unresolvedVisible: false,
    verificationExecMs: +verificationExecMs.toFixed(4),
    governanceOverheadMs: +governanceOverheadMs.toFixed(4),
    totalWorkflowMs: +(performance.now() - startTotal).toFixed(4),
    recoveryLatencyMs,
    storageOverheadBytes: storageBytes,
    memoryRssDeltaBytes: process.memoryUsage().rss - rssStart,
  };
}

function main() {
  const outIdx = process.argv.indexOf('--out');
  const outPath = outIdx !== -1 ? process.argv[outIdx + 1] : null;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s56-ma-pilot-'));
  const baselines = ['A', 'B', 'C', 'D'];
  const results = [];

  try {
    for (const workload of WORKLOADS) {
      for (const baselineId of baselines) {
        results.push(evaluateBaseline(baselineId, workload, tempDir));
      }
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const payload = {
    schema: 'vibegraph.stage5.6.milestone-a.pilot.v1',
    timestamp: new Date().toISOString(),
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      cpus: os.cpus().length,
    },
    aiTelemetry: 'TELEMETRY_UNAVAILABLE',
    note: 'Pilot qualification ONLY. Does not establish scientific superiority.',
    workloadCount: WORKLOADS.length,
    baselineCount: baselines.length,
    recordCount: results.length,
    results,
  };

  const json = JSON.stringify(payload, null, 2);
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json);
    console.log(`WROTE_PILOT_RESULTS=${outPath} RECORDS=${results.length}`);
  } else {
    console.log(json);
  }
}

main();
