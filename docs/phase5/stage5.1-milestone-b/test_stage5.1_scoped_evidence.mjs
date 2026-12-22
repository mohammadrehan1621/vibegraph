import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  evaluateScopedEvidence,
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
  computeTaskState,
  validateTaskCompletion,
} from '../../../mcp-server/dist/enforcement.js';

function run(cmd, cwd) {
  return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();
}

function write(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function sha256File(p) {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function initFixture({ withScope = true, extraFiles = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s51-mb-'));
  write(dir, 'package.json', JSON.stringify({ name: 'foldersync-sim-mb', version: '1.0.0', type: 'module' }, null, 2));
  // 3-level local dependency chain: sync.mjs -> hash.mjs -> codec.mjs
  write(dir, 'src/codec/codec.mjs', 'export function encode(s) { return String(s).length; }\n');
  write(dir, 'src/shared/hash.mjs', 'import { encode } from "../codec/codec.mjs";\nexport function digest(s) { return encode(s); }\n');
  write(dir, 'src/core/sync.mjs', 'import { digest } from "../shared/hash.mjs";\nexport function sync(x) { return digest(x); }\n');
  write(dir, 'docs/NOTES.md', '# Notes\nInitial.\n');
  write(dir, 'ui/banner.txt', 'v1 banner\n');
  for (const [k, v] of Object.entries(extraFiles)) write(dir, k, v);

  run('git init', dir);
  run('git config user.email "experiment@rehanquantlab.local"', dir);
  run('git config user.name "VG Experiment"', dir);
  run('git add .', dir);
  run('git commit -m "initial multilevel fixture"', dir);

  const cmd = 'node -e "import(\'./src/core/sync.mjs\').then(m => { if (m.sync(\'abc\') !== 3) process.exit(2); })"';
  const gate = {
    gateId: 'g-sync-test',
    title: 'Sync Core Functional Check',
    mandatory: true,
    dependsOn: [],
    tool: 'run_gate_check',
    command: cmd,
    ...(withScope ? { verificationScope: { inputs: ['src/core/sync.mjs'] } } : {}),
  };

  registerTaskContract({
    taskId: 's51-mb-task',
    projectDir: dir,
    scope: 'Verify 3-level sync core functional behavior',
    mandatoryRequirements: ['REQ-SYNC-01'],
    gates: [gate],
  });

  // Actually execute functional check (A51-IR-001)
  run(cmd, dir);
  const git = getGitState(dir);
  recordExecutionReceipt(dir, {
    taskId: 's51-mb-task',
    gateId: 'g-sync-test',
    command: cmd,
    status: 'PASS',
    exitCode: 0,
    ...git,
    artifactHashes: {},
  });

  return { dir, cmd };
}

function runScenario(id, opts, mutateFn, assertFn) {
  const f = initFixture(opts);
  try {
    const before = validateTaskCompletion(f.dir, 's51-mb-task');
    const detail = mutateFn ? mutateFn(f.dir, f.cmd) : null;
    const after = validateTaskCompletion(f.dir, 's51-mb-task');
    const gAfter = after.gateStates['g-sync-test'];
    assertFn(before, after, gAfter, detail);
    return {
      id,
      pass: true,
      beforeStatus: before.completionStatus,
      afterStatus: after.completionStatus,
      afterGateStatus: gAfter.status,
      scopeMode: gAfter.scopeMode || null,
      reason: gAfter.reason || null,
      detail,
    };
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

const results = [
  // S51-01: Default whole-project binding preserved when verificationScope omitted
  runScenario('MB-01_default_whole_project_invalidates_docs', { withScope: false },
    (d) => write(d, 'docs/NOTES.md', 'changed'),
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
      assert.equal(g.scopeMode, 'WHOLE_PROJECT');
    }),

  // S51-02: Scoped preservation on unrelated docs edit, UI edit, untracked file, and docs-only commit
  runScenario('MB-02_scoped_preserves_on_unrelated_docs', { withScope: true },
    (d, cmd) => {
      write(d, 'docs/NOTES.md', 'typo fix');
      run(cmd, d); // independent functional confirmation: behavior preserved
      return { functionalBehaviorPreserved: true };
    },
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'VERIFIED_COMPLETE');
      assert.equal(g.status, 'PASS');
      assert.equal(g.scopeMode, 'SCOPED_VERIFIED');
    }),

  runScenario('MB-03_scoped_preserves_on_unrelated_untracked', { withScope: true },
    (d) => write(d, 'scratch/temp.log', 'ephemeral'),
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'VERIFIED_COMPLETE');
      assert.equal(g.status, 'PASS');
      assert.equal(g.scopeMode, 'SCOPED_VERIFIED');
    }),

  runScenario('MB-04_scoped_preserves_on_docs_only_commit', { withScope: true },
    (d) => {
      write(d, 'docs/NOTES.md', 'committed doc change');
      run('git add docs/NOTES.md', d);
      run('git commit -m "docs only"', d);
    },
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'VERIFIED_COMPLETE');
      assert.equal(g.status, 'PASS');
      assert.equal(g.scopeMode, 'SCOPED_VERIFIED');
    }),

  // S51-03: Mandatory invalidation on direct + 2nd-level + 3rd-level dependency changes
  runScenario('MB-05_scoped_invalidates_direct_source', { withScope: true },
    (d, cmd) => {
      write(d, 'src/core/sync.mjs', 'import { digest } from "../shared/hash.mjs";\nexport function sync(x) { return digest(x) + 1; }\n');
      let funcFailed = false;
      try { run(cmd, d); } catch { funcFailed = true; }
      assert.equal(funcFailed, true, 'functional check must detect behavioral change');
      return { functionalBehaviorChanged: true };
    },
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
      assert.equal(g.scopeMode, 'SCOPED_VERIFIED');
    }),

  runScenario('MB-06_scoped_invalidates_level2_dep', { withScope: true },
    (d) => write(d, 'src/shared/hash.mjs', 'import { encode } from "../codec/codec.mjs";\nexport function digest(s) { return encode(s) * 2; }\n'),
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
    }),

  runScenario('MB-07_scoped_invalidates_level3_transitive_dep', { withScope: true },
    (d, cmd) => {
      write(d, 'src/codec/codec.mjs', 'export function encode(s) { return String(s).length + 10; }\n');
      let funcFailed = false;
      try { run(cmd, d); } catch { funcFailed = true; }
      assert.equal(funcFailed, true, 'functional check must detect level-3 behavioral change');
      return { level3FunctionalBehaviorChanged: true };
    },
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
    }),

  // S51-04: Global manifest change invalidates scoped receipt
  runScenario('MB-08_scoped_invalidates_global_package_json', { withScope: true },
    (d) => write(d, 'package.json', JSON.stringify({ name: 'foldersync-sim-mb', version: '1.0.1', type: 'module' }, null, 2)),
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
    }),

  // S51-04: Scope revision invalidates prior receipt via contractHash
  runScenario('MB-09_scope_revision_invalidates_prior_receipt', { withScope: true },
    (d, cmd) => {
      registerTaskContract({
        taskId: 's51-mb-task',
        projectDir: d,
        scope: 'Verify 3-level sync core functional behavior',
        mandatoryRequirements: ['REQ-SYNC-01'],
        gates: [{
          gateId: 'g-sync-test',
          title: 'Sync Core Functional Check',
          mandatory: true,
          dependsOn: [],
          tool: 'run_gate_check',
          command: cmd,
          verificationScope: { inputs: ['src/core/sync.mjs', 'ui/banner.txt'] },
        }],
      });
    },
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
    }),

  // S51-04: Unsupported dynamic import triggers conservative fallback
  runScenario('MB-10_dynamic_import_triggers_fallback', { withScope: true },
    (d) => {
      write(d, 'src/codec/codec.mjs', 'export async function encode(s) { const m = await import("./x.mjs"); return m; }\n');
      write(d, 'docs/NOTES.md', 'unrelated change');
    },
    (_b, after, g) => {
      assert.equal(after.completionStatus, 'INCOMPLETE');
      assert.equal(g.status, 'STALE');
      assert.equal(g.scopeMode, 'WHOLE_PROJECT_FALLBACK');
    }),

  // S51-04: Direct evaluateScopedEvidence rejects path traversal and missing inputs
  (() => {
    const f = initFixture({ withScope: true });
    try {
      const trav = evaluateScopedEvidence(f.dir, { inputs: ['../outside.mjs'] });
      const miss = evaluateScopedEvidence(f.dir, { inputs: ['src/does-not-exist.mjs'] });
      assert.equal(trav.supported, false);
      assert.equal(miss.supported, false);
      return {
        id: 'MB-11_rejects_traversal_and_missing_inputs',
        pass: true,
        traversalReason: trav.reason,
        missingReason: miss.reason,
      };
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  })(),
];

const enfPath = path.resolve('mcp-server/dist/enforcement.js');
const report = {
  suite: 'VG-S51-MB-SCOPED-EVIDENCE',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  enforcementModulePath: 'mcp-server/dist/enforcement.js',
  enforcementModuleSha256: sha256File(enfPath),
  totalScenarios: results.length,
  passedScenarios: results.filter((r) => r.pass).length,
  results,
};

console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.1-milestone-b/QUALIFICATION_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
