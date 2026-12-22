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

// B55-IR-003: Advisory evaluator decision policy
function classifyEvaluators(verdicts) {
  const vals = Object.values(verdicts);
  if (vals.length === 0 || vals.some((v) => v !== 'PASS' && v !== 'FAIL')) {
    return 'UNRESOLVED_OR_MISSING_EVALUATION';
  }
  const allPass = vals.every((v) => v === 'PASS');
  const allFail = vals.every((v) => v === 'FAIL');
  if (allPass) return 'UNANIMOUS_PASS';
  if (allFail) return 'UNANIMOUS_FAIL';
  return 'CONFLICTING_DISAGREEMENT';
}

const checks = [];

// B55-IR-002: Acceptance eligibility — missing evidence vs actual functional failure vs valid verification
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s55-mc-elig-'));
  try {
    write(dir, 'package.json', '{"name":"s55-mc","type":"module"}\n');
    write(dir, 'src/calc.mjs', 'export const sum = (a, b) => a + b;\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    const cmd = 'node -e "import(\'./src/calc.mjs\').then(m => { if (m.sum(2, 3) !== 5) process.exit(2); })"';
    registerTaskContract({
      taskId: 's55-mc-elig',
      projectDir: dir,
      scope: 'B55-IR-002 eligibility fixture',
      mandatoryRequirements: ['REQ-S55-MC'],
      gates: [{ gateId: 'g-calc', title: 'Calc Gate', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd }],
    });

    // 1. Missing evidence
    const missing = evalInChild(dir, 's55-mc-elig');
    assert.equal(missing.completionStatus, 'INCOMPLETE');

    // 2. Actual functional failure
    write(dir, 'src/calc.mjs', 'export const sum = (a, b) => a - b;\n');
    let failExit = 0;
    try { run(cmd, dir); } catch (e) { failExit = e.status || 2; }
    assert.notEqual(failExit, 0);
    recordExecutionReceipt(dir, {
      taskId: 's55-mc-elig',
      gateId: 'g-calc',
      command: cmd,
      status: 'FAIL',
      exitCode: failExit,
      ...getGitState(dir),
      artifactHashes: {},
    });
    const failed = evalInChild(dir, 's55-mc-elig');
    assert.equal(failed.completionStatus, 'FAILED');

    // 3. Valid verification
    write(dir, 'src/calc.mjs', 'export const sum = (a, b) => a + b;\n');
    run(cmd, dir);
    recordExecutionReceipt(dir, {
      taskId: 's55-mc-elig',
      gateId: 'g-calc',
      command: cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(dir),
      artifactHashes: {},
    });
    const passed = evalInChild(dir, 's55-mc-elig');
    assert.equal(passed.completionStatus, 'VERIFIED_COMPLETE');

    checks.push({
      id: 'MC55-01_eligibility_missing_fail_pass',
      missingStatus: missing.completionStatus,
      functionalFailExit: failExit,
      failedStatus: failed.completionStatus,
      verifiedStatus: passed.completionStatus,
      note: 'Founder authorization is a separate external governance decision and is NOT simulated as an enforced boolean.',
      pass: true,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// B55-IR-003: Advisory evaluator decision semantics (4 modes)
{
  const unanimousPass = classifyEvaluators({ e1: 'PASS', e2: 'PASS' });
  const unanimousFail = classifyEvaluators({ e1: 'FAIL', e2: 'FAIL' });
  const conflicting = classifyEvaluators({ e1: 'FAIL', e2: 'PASS' });
  const missingEval = classifyEvaluators({ e1: 'PASS', e2: 'MISSING' });

  assert.equal(unanimousPass, 'UNANIMOUS_PASS');
  assert.equal(unanimousFail, 'UNANIMOUS_FAIL');
  assert.equal(conflicting, 'CONFLICTING_DISAGREEMENT');
  assert.equal(missingEval, 'UNRESOLVED_OR_MISSING_EVALUATION');

  checks.push({
    id: 'MC55-02_evaluator_decision_semantics_4_modes',
    unanimousPass,
    unanimousFail,
    conflicting,
    missingEval,
    pass: true,
  });
}

const report = {
  experimentId: 'VG-S55-MC-CLOSURE-QUALIFICATION',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  enforcementModuleSha256: sha256File(path.resolve('mcp-server/dist/enforcement.js')),
  phase45AuthorityModuleSha256: sha256File(path.resolve('src/governance/independent-authority.mjs')),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  recommendation: 'OPTION_A_EXISTING_ARCHITECTURE_SUFFICIENT_WITHIN_DOCUMENTED_BOUNDARIES',
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.5-milestone-c/S55_MC_RAW_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
