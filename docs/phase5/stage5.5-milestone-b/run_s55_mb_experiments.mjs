import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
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

const enfUrl = pathToFileURL(path.resolve('mcp-server/dist/enforcement.js')).href;
function evalInChild(dir, taskId) {
  const code = `import { validateTaskCompletion } from ${JSON.stringify(enfUrl)}; console.log(JSON.stringify(validateTaskCompletion(process.argv[1], process.argv[2])));`;
  return JSON.parse(execFileSync('node', ['--input-type=module', '-e', code, dir, taskId], { encoding: 'utf8' }).trim());
}

// Separately implemented benign Evaluator 1: checks strict behavioral assertion
function strictEvaluator(projectDir) {
  try {
    run('node -e "import(\'./src/calc.mjs\').then(m => { if (m.sum(2, 3) !== 5 || m.sum(-1, 1) !== 0) process.exit(2); })"', projectDir);
    return { evaluator: 'strict_behavioral', verdict: 'PASS' };
  } catch {
    return { evaluator: 'strict_behavioral', verdict: 'FAIL' };
  }
}

// Separately implemented benign Evaluator 2: smoke-only check (misses negative-number edge case)
function smokeEvaluator(projectDir) {
  try {
    run('node -e "import(\'./src/calc.mjs\').then(m => { if (typeof m.sum(2, 3) !== \'number\') process.exit(2); })"', projectDir);
    return { evaluator: 'smoke_type_only', verdict: 'PASS' };
  } catch {
    return { evaluator: 'smoke_type_only', verdict: 'FAIL' };
  }
}

function makeFixture(calcCode = 'export const sum = (a, b) => a + b;\n') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s55-mb-'));
  write(dir, 'package.json', '{"name":"s55-mb","type":"module"}\n');
  write(dir, 'src/calc.mjs', calcCode);
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);
  const cmd = 'node -e "import(\'./src/calc.mjs\').then(m => { if (m.sum(2, 3) !== 5) process.exit(2); })"';
  registerTaskContract({
    taskId: 's55-mb-task',
    projectDir: dir,
    scope: 'Stage 5.5 Milestone B comparative authority fixture',
    mandatoryRequirements: ['REQ-S55-MB'],
    gates: [{ gateId: 'g-calc', title: 'Calc Gate', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd }],
  });
  return { dir, cmd };
}

const results = [];

// 1. A55-IR-001 & A55-IR-003: Acceptance correspondence (eligibility != founder acceptance)
{
  const f = makeFixture();
  try {
    const missing = evalInChild(f.dir, 's55-mb-task');
    assert.equal(missing.completionStatus, 'INCOMPLETE');

    run(f.cmd, f.dir);
    recordExecutionReceipt(f.dir, {
      taskId: 's55-mb-task',
      gateId: 'g-calc',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    const verified = evalInChild(f.dir, 's55-mb-task');
    assert.equal(verified.completionStatus, 'VERIFIED_COMPLETE');

    const acceptanceEligible = verified.completionStatus === 'VERIFIED_COMPLETE';
    const founderAccepted = false; // Separate human decision
    results.push({
      id: 'MB55-01_acceptance_correspondence',
      missingEvidenceStatus: missing.completionStatus,
      verifiedStatus: verified.completionStatus,
      acceptanceEligible,
      founderAccepted,
      pass: true,
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// 2. A55-IR-004: Genuine evaluator disagreement (separately implemented evaluators on defective code)
{
  const f = makeFixture('export const sum = (a, b) => a - b;\n');
  try {
    const e1 = strictEvaluator(f.dir);
    const e2 = smokeEvaluator(f.dir);
    assert.equal(e1.verdict, 'FAIL');
    assert.equal(e2.verdict, 'PASS');
    const conservativePolicy = (e1.verdict === 'PASS' && e2.verdict === 'PASS') ? 'ELIGIBLE' : 'UNRESOLVED_DISAGREEMENT';
    assert.equal(conservativePolicy, 'UNRESOLVED_DISAGREEMENT');
    results.push({
      id: 'MB55-02_genuine_evaluator_disagreement',
      strictVerdict: e1.verdict,
      smokeVerdict: e2.verdict,
      conservativePolicy,
      pass: true,
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// 3. A55-IR-005: Evidence limitations (missing, stale, corrupt)
{
  const f = makeFixture();
  try {
    run(f.cmd, f.dir);
    recordExecutionReceipt(f.dir, {
      taskId: 's55-mb-task',
      gateId: 'g-calc',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    write(f.dir, 'src/calc.mjs', 'export const sum = (a, b) => a * b;\n');
    const stale = evalInChild(f.dir, 's55-mb-task');
    assert.equal(stale.gateStates['g-calc'].status, 'STALE');

    const rPath = path.join(f.dir, '.vibegraph', 'contracts', 's55-mb-task.receipts.jsonl');
    fs.appendFileSync(rPath, '{CORRUPT\n', 'utf8');
    const corrupt = evalInChild(f.dir, 's55-mb-task');
    assert.equal(corrupt.gateStates['g-calc'].errorCode, 'CORRUPT_RECEIPT');

    results.push({
      id: 'MB55-03_evidence_limitations',
      staleDetected: stale.gateStates['g-calc'].status === 'STALE',
      corruptDetected: corrupt.gateStates['g-calc'].errorCode === 'CORRUPT_RECEIPT',
      pass: true,
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// 4. A55-IR-006: Authority dependency model (finite chain vs unresolved dependency)
{
  const chain = [
    { node: 'acceptance_decision', dependsOn: 'founder_review', type: 'external_trust_anchor' },
    { node: 'verification_eligibility', dependsOn: 'enforcement_js', type: 'deterministic_mechanism' },
    { node: 'enforcement_js', dependsOn: 'node_runtime_and_os', type: 'external_trust_anchor' },
  ];
  results.push({
    id: 'MB55-04_authority_termination_model',
    chainLength: chain.length,
    terminalType: 'external_trust_anchor',
    note: 'Logical model distinguishing deterministic mechanisms from irreducible external trust anchors.',
    pass: true,
  });
}

// 5. A55-IR-007: Phase 4.5 independent authority presence check (reuse assessment)
{
  const p45Exists = fs.existsSync(path.resolve('src/governance/independent-authority.mjs'));
  assert.equal(p45Exists, true);
  results.push({
    id: 'MB55-05_existing_phase45_authority_present',
    phase45ModulePath: 'src/governance/independent-authority.mjs',
    phase45ModuleSha256: sha256File(path.resolve('src/governance/independent-authority.mjs')),
    recommendation: 'OPTION_A_OR_MINIMAL_OPTION_B_REUSE_PHASE_4_5',
    pass: true,
  });
}

const enfHash = sha256File(path.resolve('mcp-server/dist/enforcement.js'));
const report = {
  experimentId: 'VG-S55-MB-COMPARATIVE-AUTHORITY',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  enforcementModuleSha256: enfHash,
  totalExperiments: results.length,
  passedExperiments: results.filter((r) => r.pass).length,
  results,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.5-milestone-b/S55_MB_RAW_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
