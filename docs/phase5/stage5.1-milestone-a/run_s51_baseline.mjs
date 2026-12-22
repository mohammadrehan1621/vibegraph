import assert from 'node:assert/strict';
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

function run(cmd, cwd) {
  return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();
}

function write(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function initFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s51-exp-'));
  write(dir, 'package.json', JSON.stringify({ name: 'foldersync-sim', version: '1.0.0', type: 'module' }, null, 2));
  write(dir, 'src/shared/hash.mjs', 'export function digest(s) { return String(s).length; }\n');
  write(dir, 'src/core/sync.mjs', 'import { digest } from "../shared/hash.mjs";\nexport function sync(x) { return digest(x); }\n');
  write(dir, 'docs/NOTES.md', '# Notes\nInitial.\n');
  write(dir, 'ui/banner.txt', 'v1 banner\n');

  run('git init', dir);
  run('git config user.email "experiment@rehanquantlab.local"', dir);
  run('git config user.name "VG Experiment"', dir);
  run('git add .', dir);
  run('git commit -m "initial fixture"', dir);

  const contract = registerTaskContract({
    taskId: 's51-sync-gate',
    projectDir: dir,
    scope: 'Verify src/core/sync.mjs behavior only',
    mandatoryRequirements: ['REQ-SYNC-01'],
    gates: [
      {
        gateId: 'g-sync-test',
        title: 'Sync Core Unit Check',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: 'node -e "process.exit(0)"',
      },
    ],
  });

  const git = getGitState(dir);
  const receipt = recordExecutionReceipt(dir, {
    taskId: 's51-sync-gate',
    gateId: 'g-sync-test',
    command: 'node -e "process.exit(0)"',
    status: 'PASS',
    exitCode: 0,
    ...git,
    artifactHashes: {},
  });

  return { dir, contract, baselineGit: git, baselineReceiptId: receipt.receiptId };
}

function observe(label, mutateFn) {
  const f = initFixture();
  try {
    const before = validateTaskCompletion(f.dir, 's51-sync-gate');
    mutateFn(f.dir);
    const afterGit = getGitState(f.dir);
    const after = validateTaskCompletion(f.dir, 's51-sync-gate');
    return {
      scenario: label,
      beforeStatus: before.completionStatus,
      beforeGateStatus: before.gateStates['g-sync-test'].status,
      afterStatus: after.completionStatus,
      afterGateStatus: after.gateStates['g-sync-test'].status,
      afterReason: after.gateStates['g-sync-test'].reason || null,
      gitCommitChanged: f.baselineGit.gitCommit !== afterGit.gitCommit,
      gitDirtyChanged: f.baselineGit.gitDirty !== afterGit.gitDirty,
      workingTreeDigestChanged: f.baselineGit.workingTreeDigest !== afterGit.workingTreeDigest,
    };
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

const results = [
  observe('S0_baseline_no_change', () => {}),
  observe('S1_relevant_source_change', (d) => write(d, 'src/core/sync.mjs', 'import { digest } from "../shared/hash.mjs";\nexport function sync(x) { return digest(x) + 1; }\n')),
  observe('S2_unrelated_docs_change', (d) => write(d, 'docs/NOTES.md', '# Notes\nUpdated typo fix.\n')),
  observe('S3_unrelated_ui_asset_change', (d) => write(d, 'ui/banner.txt', 'v2 banner\n')),
  observe('S4_shared_transitive_dependency_change', (d) => write(d, 'src/shared/hash.mjs', 'export function digest(s) { return String(s).length * 2; }\n')),
  observe('S5_unrelated_untracked_file', (d) => write(d, 'scratch/temp.log', 'ephemeral output\n')),
  observe('S6_global_manifest_change', (d) => write(d, 'package.json', JSON.stringify({ name: 'foldersync-sim', version: '1.0.1', type: 'module' }, null, 2))),
  observe('S7_commit_touching_only_docs', (d) => {
    write(d, 'docs/NOTES.md', '# Notes\nCommitted doc update.\n');
    run('git add docs/NOTES.md', d);
    run('git commit -m "docs only"', d);
  }),
];

const summary = {
  experimentId: 'VG-S51-MA-EMPIRICAL-001',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  enforcementModule: 'mcp-server/dist/enforcement.js',
  baselineCommit: '31382913e7d82c26d2134ae16e713b477c964f38',
  publicDistributionCheckpoint: '0e0d0c52e7a5a5521d920a5a17e674121146ce45',
  totalScenarios: results.length,
  scenarios: results,
};

console.log(JSON.stringify(summary, null, 2));
fs.writeFileSync('docs/phase5/stage5.1-milestone-a/EMPIRICAL_BASELINE_RESULTS.json', JSON.stringify(summary, null, 2), 'utf8');
