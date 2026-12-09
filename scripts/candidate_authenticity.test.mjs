import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  registerTaskContract,
  recordExecutionReceipt,
  validateTaskCompletion,
  getGitState,
  canonicalizeWorkspace
} from '../mcp-server/dist/enforcement.js';

function makeTempWorkspace(withGit = true) {
  const ws = mkdtempSync(join(tmpdir(), 'vg-cand-test-'));
  if (withGit) {
    execSync('git init', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.name "Test"', { cwd: ws, stdio: 'ignore' });
    writeFileSync(join(ws, 'init.txt'), 'init\n', 'utf8');
    execSync('git add init.txt && git commit -m "init"', { cwd: ws, stdio: 'ignore' });
  }
  return ws;
}

function makeContract(ws, taskId, scope = 'Candidate authenticity test') {
  return registerTaskContract({
    taskId,
    projectDir: ws,
    scope,
    mandatoryRequirements: ['Gate 1 must pass'],
    gates: [
      { gateId: 'g1', title: 'Gate 1', mandatory: true, dependsOn: [], tool: 'run_gate_check' }
    ]
  });
}

test('1. Cross-workspace receipt substitution is REJECTED by canonical workspace binding', () => {
  const wsA = makeTempWorkspace();
  const wsB = makeTempWorkspace();
  try {
    makeContract(wsA, 'task-ws');
    makeContract(wsB, 'task-ws');
    const receiptA = recordExecutionReceipt(wsA, {
      taskId: 'task-ws',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo wsA',
      outputTail: 'wsA',
      ...getGitState(wsA)
    });
    appendFileSync(join(wsB, '.vibegraph', 'contracts', 'task-ws.receipts.jsonl'), JSON.stringify(receiptA) + '\n', 'utf8');
    const resB = validateTaskCompletion(wsB, 'task-ws');
    assert.equal(resB.completionStatus, 'FAILED');
    assert.match(resB.gateStates.g1.reason, /Workspace binding mismatch/);
  } finally {
    rmSync(wsA, { recursive: true, force: true });
    rmSync(wsB, { recursive: true, force: true });
  }
});

test('2. Windows case-insensitive canonical workspace binding matches same directory', () => {
  const ws = makeTempWorkspace();
  try {
    assert.equal(canonicalizeWorkspace(ws), canonicalizeWorkspace(ws.toUpperCase()));
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('3. Dirty working-tree digest distinguishes two different dirty states with same gitCommit and gitDirty=true', () => {
  const ws = makeTempWorkspace();
  try {
    writeFileSync(join(ws, 'init.txt'), 'v1-dirty-A\n', 'utf8');
    makeContract(ws, 'task-dirty');
    recordExecutionReceipt(ws, {
      taskId: 'task-dirty',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo dirtyA',
      outputTail: 'dirtyA',
      ...getGitState(ws)
    });
    assert.equal(validateTaskCompletion(ws, 'task-dirty').completionStatus, 'VERIFIED_COMPLETE');

    writeFileSync(join(ws, 'init.txt'), 'v1-dirty-B\n', 'utf8');
    const res2 = validateTaskCompletion(ws, 'task-dirty');
    assert.equal(res2.completionStatus, 'INCOMPLETE');
    assert.equal(res2.gateStates.g1.status, 'STALE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('4. Contract revision binding rejects receipts from prior contractHash', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-rev', 'Scope v1');
    recordExecutionReceipt(ws, {
      taskId: 'task-rev',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo v1',
      outputTail: 'v1',
      ...getGitState(ws)
    });
    assert.equal(validateTaskCompletion(ws, 'task-rev').completionStatus, 'VERIFIED_COMPLETE');

    makeContract(ws, 'task-rev', 'Scope v2');
    const res = validateTaskCompletion(ws, 'task-rev');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates.g1.status, 'STALE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('5. Negative test retained: Level A same-OS-identity fabrication still possible without independent authority', () => {
  const ws = makeTempWorkspace();
  try {
    const contract = makeContract(ws, 'task-fab');
    const base = {
      receiptId: randomUUID(),
      workspaceCanonical: canonicalizeWorkspace(ws),
      contractHash: contract.contractHash,
      taskId: 'task-fab',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo forged',
      outputTail: 'forged',
      ...getGitState(ws)
    };
    const signed = { ...base, receiptHash: createHash('sha256').update(JSON.stringify(base)).digest('hex') };
    appendFileSync(join(ws, '.vibegraph', 'contracts', 'task-fab.receipts.jsonl'), JSON.stringify(signed) + '\n', 'utf8');
    assert.equal(validateTaskCompletion(ws, 'task-fab').completionStatus, 'VERIFIED_COMPLETE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('6. Verification Failure Invariant: non-Git workspace and historical missing/null verifiable fields cannot achieve VERIFIED_COMPLETE', () => {
  const wsNoGit = makeTempWorkspace(false);
  const wsGit = makeTempWorkspace(true);
  try {
    makeContract(wsNoGit, 'task-nogit');
    recordExecutionReceipt(wsNoGit, {
      taskId: 'task-nogit',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo nogit',
      outputTail: 'nogit',
      ...getGitState(wsNoGit)
    });
    const resNoGit = validateTaskCompletion(wsNoGit, 'task-nogit');
    assert.equal(resNoGit.completionStatus, 'FAILED');
    assert.match(resNoGit.gateStates.g1.reason, /Source-state unverifiable/);

    // Historical receipt with missing verifiable field
    const c = makeContract(wsGit, 'task-hist');
    const base = {
      receiptId: randomUUID(),
      workspaceCanonical: canonicalizeWorkspace(wsGit),
      contractHash: c.contractHash,
      taskId: 'task-hist',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo hist',
      outputTail: 'hist',
      gitCommit: getGitState(wsGit).gitCommit,
      gitDirty: false
    };
    const signed = { ...base, receiptHash: createHash('sha256').update(JSON.stringify(base)).digest('hex') };
    appendFileSync(join(wsGit, '.vibegraph', 'contracts', 'task-hist.receipts.jsonl'), JSON.stringify(signed) + '\n', 'utf8');
    const resHist = validateTaskCompletion(wsGit, 'task-hist');
    assert.equal(resHist.completionStatus, 'FAILED');
    assert.match(resHist.gateStates.g1.reason, /Source-state unverifiable/);
  } finally {
    rmSync(wsNoGit, { recursive: true, force: true });
    rmSync(wsGit, { recursive: true, force: true });
  }
});

test('7. Untracked nested directory file modification invalidates VERIFIED_COMPLETE to STALE', () => {
  const ws = makeTempWorkspace();
  try {
    mkdirSync(join(ws, 'nested', 'sub'), { recursive: true });
    writeFileSync(join(ws, 'nested', 'sub', 'file.txt'), 'v1\n', 'utf8');
    makeContract(ws, 'task-nested');
    recordExecutionReceipt(ws, {
      taskId: 'task-nested',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo nested',
      outputTail: 'nested',
      ...getGitState(ws)
    });
    assert.equal(validateTaskCompletion(ws, 'task-nested').completionStatus, 'VERIFIED_COMPLETE');

    writeFileSync(join(ws, 'nested', 'sub', 'file.txt'), 'v2\n', 'utf8');
    const res = validateTaskCompletion(ws, 'task-nested');
    assert.equal(res.completionStatus, 'INCOMPLETE');
    assert.equal(res.gateStates.g1.status, 'STALE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
