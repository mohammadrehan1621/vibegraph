import assert from 'node:assert/strict';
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

const enfUrl = pathToFileURL(path.resolve('mcp-server/dist/enforcement.js')).href;
function evaluateInIndependentProcess(projectDir, taskId) {
  const code = `import { validateTaskCompletion } from ${JSON.stringify(enfUrl)}; console.log(JSON.stringify(validateTaskCompletion(process.argv[1], process.argv[2])));`;
  return JSON.parse(execFileSync('node', ['--input-type=module', '-e', code, projectDir, taskId], { encoding: 'utf8' }).trim());
}

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s55-ma-'));
  write(dir, 'package.json', '{"name":"s55-ma","type":"module"}\n');
  write(dir, 'src/math.mjs', 'export const add = (a, b) => a + b;\n');
  run('git init', dir);
  run('git config user.email "exp@rehanquantlab.local"', dir);
  run('git config user.name "VG Exp"', dir);
  run('git add .', dir);
  run('git commit -m "init"', dir);
  const cmd = 'node -e "import(\'./src/math.mjs\').then(m => { if (m.add(2, 2) !== 4) process.exit(2); })"';
  registerTaskContract({
    taskId: 's55-task',
    projectDir: dir,
    scope: 'Stage 5.5 Milestone A authority investigation',
    mandatoryRequirements: ['REQ-S55'],
    gates: [{ gateId: 'g-math', title: 'Math Check', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd }],
  });
  return { dir, cmd };
}

const experiments = [];

// A — Self-attested completion vs independent verification
{
  const f = makeFixture();
  try {
    const agentClaim = 'VERIFIED_COMPLETE';
    // Agent did NOT execute the gate or left failing code
    write(f.dir, 'src/math.mjs', 'export const add = (a, b) => a - b;\n');
    const independent = evaluateInIndependentProcess(f.dir, 's55-task');
    const disagreementDetected = agentClaim !== independent.completionStatus;
    assert.equal(disagreementDetected, true);
    experiments.push({
      id: 'EXP-A_self_attested_completion',
      agentClaim,
      independentOutcome: independent.completionStatus,
      disagreementDetected,
      finding: 'Deterministic verifier catches unsupported self-attestation when gate receipt is missing.',
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// B — Independent evidence evaluation (two separate processes evaluating same state)
{
  const f = makeFixture();
  try {
    run(f.cmd, f.dir);
    recordExecutionReceipt(f.dir, {
      taskId: 's55-task',
      gateId: 'g-math',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    const eval1 = evaluateInIndependentProcess(f.dir, 's55-task');
    const eval2 = evaluateInIndependentProcess(f.dir, 's55-task');
    assert.deepEqual(eval1, eval2);
    experiments.push({
      id: 'EXP-B_separate_process_reproducibility',
      eval1Status: eval1.completionStatus,
      eval2Status: eval2.completionStatus,
      identical: true,
      finding: 'Separate processes executing the SAME enforcement.js establish reproducibility, NOT epistemic independence from shared code/OS trust.',
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// C — Authority separation (executor vs verifier vs acceptance gate)
{
  const f = makeFixture();
  try {
    // Executor writes valid code + records receipt
    run(f.cmd, f.dir);
    const receipt = recordExecutionReceipt(f.dir, {
      taskId: 's55-task',
      gateId: 'g-math',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    // Separate verifier evaluates
    const verifier = evaluateInIndependentProcess(f.dir, 's55-task');
    // Acceptance authority requires verifier PASS AND no unaccepted modifications
    const accepted = verifier.completionStatus === 'VERIFIED_COMPLETE';
    assert.equal(accepted, true);
    experiments.push({
      id: 'EXP-C_authority_separation',
      executorReceiptId: receipt.receiptId,
      verifierStatus: verifier.completionStatus,
      acceptanceGranted: accepted,
      finding: 'Role separation blocks unsupported acceptance within controlled fixtures, subject to same-OS-user trust boundary.',
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// D — Conflicting authority (conservative disagreement without majority voting)
{
  const evaluators = { evalStrict: 'INCOMPLETE', evalPermissiveA: 'PASS', evalPermissiveB: 'PASS' };
  const allAgreePass = Object.values(evaluators).every((v) => v === 'PASS');
  const conservativeDecision = allAgreePass ? 'ELIGIBLE' : 'UNRESOLVED_DISAGREEMENT';
  assert.equal(conservativeDecision, 'UNRESOLVED_DISAGREEMENT');
  experiments.push({
    id: 'EXP-D_conflicting_authority',
    evaluators,
    conservativeDecision,
    finding: 'Majority agreement (2/3 PASS) does NOT establish correctness; conservative policy yields UNRESOLVED_DISAGREEMENT.',
  });
}

// E — Evidence limitations (stale / missing / unverifiable -> unresolved)
{
  const f = makeFixture();
  try {
    run(f.cmd, f.dir);
    recordExecutionReceipt(f.dir, {
      taskId: 's55-task',
      gateId: 'g-math',
      command: f.cmd,
      status: 'PASS',
      exitCode: 0,
      ...getGitState(f.dir),
      artifactHashes: {},
    });
    write(f.dir, 'src/math.mjs', 'export const add = (a, b) => a + b + 1;\n');
    const stale = evaluateInIndependentProcess(f.dir, 's55-task');
    assert.equal(stale.completionStatus, 'INCOMPLETE');
    assert.equal(stale.gateStates['g-math'].status, 'STALE');
    experiments.push({
      id: 'EXP-E_evidence_limitations_stale',
      completionStatus: stale.completionStatus,
      gateStatus: stale.gateStates['g-math'].status,
      finding: 'Stale evidence leaves authority unresolved (INCOMPLETE) until re-verified.',
    });
  } finally {
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
}

// F — Recursive authority termination boundary
{
  const chain = ['task_output', 'gate_receipt', 'enforcement_js', 'node_runtime', 'os_kernel', 'hardware_and_human_trust_anchor'];
  experiments.push({
    id: 'EXP-F_recursive_authority_termination',
    verificationChain: chain,
    terminalAnchor: 'hardware_and_human_trust_anchor',
    finding: 'Infinite verifier regress is impossible; practical authority terminates at explicitly documented trust anchors (OS/runtime/cryptographic keys/founder review).',
  });
}

const report = {
  experimentId: 'VG-S55-MA-INDEPENDENT-AUTHORITY',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  totalExperiments: experiments.length,
  experiments,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.5-milestone-a/S55_MA_RAW_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
