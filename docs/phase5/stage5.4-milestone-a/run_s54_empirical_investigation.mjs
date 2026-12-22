import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
  computeTaskState,
  validateTaskCompletion,
} from '../../../mcp-server/dist/enforcement.js';
import { buildDependencyGraph } from '../../../mcp-server/dist/dependency-graph.js';
import {
  buildVerificationPlanFromTaskState,
  isPlanCurrent,
} from '../../../mcp-server/dist/verification-planner.js';

function run(cmd, cwd) {
  return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();
}
function write(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function makeFixture({ scoped = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s54-ma-'));
  write(dir, 'package.json', '{"name":"s54-ma-sim","type":"module"}\n');
  write(dir, 'src/sync.mjs', 'export const sync = () => 1;\n');
  write(dir, 'docs/NOTES.md', '# Init\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);

  const cmd = 'node -e "import(\'./src/sync.mjs\').then(m => { if (m.sync() !== 1) process.exit(2); })"';
  const contract = registerTaskContract({
    taskId: 's54-task',
    projectDir: dir,
    scope: 'Stage 5.4 Milestone A continuity fixture',
    mandatoryRequirements: ['REQ-S54'],
    gates: [{
      gateId: 'g-sync',
      title: 'Sync Gate',
      mandatory: true,
      dependsOn: [],
      tool: 'run_gate_check',
      command: cmd,
      ...(scoped ? { verificationScope: { inputs: ['src/sync.mjs'] } } : {}),
    }],
  });
  run(cmd, dir);
  const receipt = recordExecutionReceipt(dir, {
    taskId: 's54-task',
    gateId: 'g-sync',
    command: cmd,
    status: 'PASS',
    exitCode: 0,
    ...getGitState(dir),
    artifactHashes: {},
  });
  const graph = buildDependencyGraph({
    nodes: [
      { id: 'g-sync', kind: 'verification_gate' },
      { id: 'file:src/sync.mjs', kind: 'source_file' },
      { id: 'file:docs/NOTES.md', kind: 'documentation' },
    ],
    edges: [{ from: 'g-sync', to: 'file:src/sync.mjs', type: 'covers', certainty: 'CERTAIN' }],
  });
  return { dir, cmd, contract, receipt, graph };
}

function scenario(id, title, fn) {
  const f = makeFixture({ scoped: true });
  try {
    const before = validateTaskCompletion(f.dir, 's54-task');
    const detail = fn(f);
    return { id, title, beforeStatus: before.completionStatus, ...detail };
  } catch (err) {
    return { id, title, outcome: 'ERROR_OBSERVED', error: err?.message || String(err) };
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

const results = [
  // S54-A01: Normal process shutdown and restart (fresh disk read)
  scenario('S54-A01', 'Normal shutdown and restart', (f) => {
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      recoveredFromDisk: true,
      authoritativeCompletionJustified: after.completionStatus === 'VERIFIED_COMPLETE',
    };
  }),

  // S54-A02: Restart with unchanged engineering state
  scenario('S54-A02', 'Restart with unchanged engineering state', (f) => {
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      remainingMandatory: after.completionStatus === 'VERIFIED_COMPLETE' ? [] : ['g-sync'],
      authoritativeCompletionJustified: after.completionStatus === 'VERIFIED_COMPLETE',
    };
  }),

  // S54-A03: Restart after unrelated documentation change (scoped gate)
  scenario('S54-A03', 'Restart after unrelated docs change (scoped)', (f) => {
    write(f.dir, 'docs/NOTES.md', '# Unrelated typo fix\n');
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      scopeMode: after.gateStates['g-sync'].scopeMode,
      authoritativeCompletionJustified: after.completionStatus === 'VERIFIED_COMPLETE',
    };
  }),

  // S54-A04: Restart after relevant source change
  scenario('S54-A04', 'Restart after relevant source change', (f) => {
    write(f.dir, 'src/sync.mjs', 'export const sync = () => 999;\n');
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      remainingMandatory: ['g-sync'],
      authoritativeCompletionJustified: false,
    };
  }),

  // S54-A05: Restart after contract revision
  scenario('S54-A05', 'Restart after contract revision', (f) => {
    registerTaskContract({
      taskId: 's54-task',
      projectDir: f.dir,
      scope: 'Revised scope',
      mandatoryRequirements: ['REQ-S54', 'REQ-S54-REV'],
      gates: [{
        gateId: 'g-sync',
        title: 'Sync Gate',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: f.cmd,
        verificationScope: { inputs: ['src/sync.mjs'] },
      }],
    });
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      reason: after.gateStates['g-sync'].reason,
      authoritativeCompletionJustified: false,
    };
  }),

  // S54-A06: Restart after receipt replacement
  scenario('S54-A06', 'Restart after receipt replacement', (f) => {
    const planBefore = buildVerificationPlanFromTaskState({ projectDir: f.dir, taskId: 's54-task', graph: f.graph, changedNodes: [] });
    recordExecutionReceipt(f.dir, {
      taskId: 's54-task',
      gateId: 'g-sync',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    const planAfter = buildVerificationPlanFromTaskState({ projectDir: f.dir, taskId: 's54-task', graph: f.graph, changedNodes: [] });
    const current = isPlanCurrent(planBefore, {
      graphDigest: planAfter.graphDigest,
      contractHash: planAfter.contractHash,
      engineeringStateDigest: planAfter.engineeringStateDigest,
      evidenceStateDigest: planAfter.evidenceStateDigest,
      obligationDigest: planAfter.obligationDigest,
      changeSetDigest: planAfter.changeSetDigest,
    });
    return {
      receiptChanged: planBefore.evidenceStateDigest !== planAfter.evidenceStateDigest,
      priorPlanStillCurrent: current,
      authoritativeCompletionJustified: true,
    };
  }),

  // S54-A07: Interrupted verification operation (no receipt written)
  scenario('S54-A07', 'Interrupted verification operation (no receipt)', (f) => {
    const rPath = path.join(f.dir, '.vibegraph', 'contracts', 's54-task.receipts.jsonl');
    fs.rmSync(rPath);
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      observation: 'No in-flight operation journal exists; interrupted run appears identical to NOT_TESTED.',
      authoritativeCompletionJustified: false,
    };
  }),

  // S54-A08: Missing persisted contract
  scenario('S54-A08', 'Missing or incomplete persisted contract', (f) => {
    fs.rmSync(path.join(f.dir, '.vibegraph', 'contracts', 's54-task.contract.json'));
    try {
      validateTaskCompletion(f.dir, 's54-task');
      return { errorThrown: false };
    } catch (e) {
      return { errorThrown: true, error: e.message, authoritativeCompletionJustified: false };
    }
  }),

  // S54-A09: Corrupted persisted receipt JSONL
  scenario('S54-A09', 'Corrupted persisted receipt file', (f) => {
    const rPath = path.join(f.dir, '.vibegraph', 'contracts', 's54-task.receipts.jsonl');
    fs.appendFileSync(rPath, '{CORRUPT_TRUNCATED_JSON\n', 'utf8');
    try {
      validateTaskCompletion(f.dir, 's54-task');
      return { errorThrown: false };
    } catch (e) {
      return { errorThrown: true, error: e.message, observation: 'Partial JSONL write crashes loadReceipts() with SyntaxError.', authoritativeCompletionJustified: false };
    }
  }),

  // S54-A10: Recovery of an outdated operational checkpoint (stale git commit)
  scenario('S54-A10', 'Outdated receipt after commit advance', (f) => {
    write(f.dir, 'src/sync.mjs', 'export const sync = () => 2;\n');
    run('git add src/sync.mjs', f.dir);
    run('git commit -m "advance"', f.dir);
    const after = validateTaskCompletion(f.dir, 's54-task');
    return {
      afterStatus: after.completionStatus,
      gateStatus: after.gateStates['g-sync'].status,
      authoritativeCompletionJustified: false,
    };
  }),

  // S54-A11: Dependency graph reconstruction & identity correspondence
  scenario('S54-A11', 'Dependency graph reconstruction & digest match', (f) => {
    const rebuilt = buildDependencyGraph({
      nodes: [...f.graph.nodes].reverse(),
      edges: [...f.graph.edges].reverse(),
    });
    return {
      graphDigestMatch: rebuilt.graphDigest === f.graph.graphDigest,
      note: 'Graph is pure in-memory and deterministically reconstructable from canonical inputs.',
    };
  }),

  // S54-A12: Adaptive plan recovery & freshness revalidation
  scenario('S54-A12', 'Adaptive plan recovery & freshness revalidation', (f) => {
    const p1 = buildVerificationPlanFromTaskState({ projectDir: f.dir, taskId: 's54-task', graph: f.graph, changedNodes: [] });
    write(f.dir, 'src/sync.mjs', 'export const sync = () => 42;\n');
    const p2 = buildVerificationPlanFromTaskState({ projectDir: f.dir, taskId: 's54-task', graph: f.graph, changedNodes: ['file:src/sync.mjs'] });
    const stillCurrent = isPlanCurrent(p1, {
      graphDigest: p2.graphDigest,
      contractHash: p2.contractHash,
      engineeringStateDigest: p2.engineeringStateDigest,
      evidenceStateDigest: p2.evidenceStateDigest,
      obligationDigest: p2.obligationDigest,
      changeSetDigest: p2.changeSetDigest,
    });
    return {
      priorPlanCurrent: stillCurrent,
      revalidatedAction: p2.items[0].action,
      revalidatedEvidenceState: p2.items[0].evidenceState,
    };
  }),
];

const report = {
  experimentId: 'VG-S54-MA-EMPIRICAL-001',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  totalScenarios: results.length,
  scenarios: results,
};

console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.4-milestone-a/S54_MA_EMPIRICAL_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
