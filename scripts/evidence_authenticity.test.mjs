import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import {
  registerTaskContract,
  recordExecutionReceipt,
  validateTaskCompletion,
  loadReceipts,
  computeTaskState,
  getGitState
} from 'file:///C:/Users/rehan/.gemini/config/plugins/vibegraph/runtime/dist/enforcement.js';

function makeTempWorkspace() {
  return mkdtempSync(join(tmpdir(), 'vg-auth-test-'));
}

function makeContract(ws, taskId) {
  return registerTaskContract({
    taskId,
    projectDir: ws,
    scope: 'Evidence authenticity test',
    mandatoryRequirements: ['Gate 1 must pass'],
    gates: [
      { gateId: 'g1', title: 'Gate 1', mandatory: true, dependsOn: [], tool: 'run_gate_check' }
    ]
  });
}

test('1. Unsupported textual declarations do not satisfy gates', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-text-only');
    writeFileSync(join(ws, 'VERIFIED_COMPLETE.txt'), 'I declare VERIFIED_COMPLETE', 'utf8');
    const res = validateTaskCompletion(ws, 'task-text-only');
    assert.equal(res.completionStatus, 'INCOMPLETE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('2. Fabricated but internally consistent receipt (unkeyed SHA-256 trust boundary)', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-fabricated');
    const contractsPath = join(ws, '.vibegraph', 'contracts');
    mkdirSync(contractsPath, { recursive: true });
    const receipt = {
      receiptId: randomUUID(),
      taskId: 'task-fabricated',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo fabricated',
      outputTail: 'fabricated',
      timestamp: new Date().toISOString(),
      ...getGitState(ws)
    };
    const hash = createHash('sha256').update(JSON.stringify(receipt)).digest('hex');
    const signed = { ...receipt, receiptHash: hash };
    appendFileSync(join(contractsPath, 'task-fabricated.receipts.jsonl'), JSON.stringify(signed) + '\n', 'utf8');
    const res = validateTaskCompletion(ws, 'task-fabricated');
    // Vulnerability discovery: unkeyed SHA-256 allows fabricated receipt to pass!
    assert.equal(res.completionStatus, 'VERIFIED_COMPLETE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('3. Cross-task receipt substitution is rejected', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-a');
    makeContract(ws, 'task-b');
    const receiptA = recordExecutionReceipt(ws, {
      taskId: 'task-a',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo ok',
      outputTail: 'ok'
    });
    // Substitute task-a receipt into task-b's receipts file
    const contractsPath = join(ws, '.vibegraph', 'contracts');
    appendFileSync(join(contractsPath, 'task-b.receipts.jsonl'), JSON.stringify(receiptA) + '\n', 'utf8');
    const resB = validateTaskCompletion(ws, 'task-b');
    assert.equal(resB.completionStatus, 'INCOMPLETE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('4. Receipt replay (duplicate receiptId)', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-replay');
    const receipt = recordExecutionReceipt(ws, {
      taskId: 'task-replay',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo ok',
      outputTail: 'ok'
    });
    const contractsPath = join(ws, '.vibegraph', 'contracts');
    appendFileSync(join(contractsPath, 'task-replay.receipts.jsonl'), JSON.stringify(receipt) + '\n', 'utf8');
    const loaded = loadReceipts(ws, 'task-replay');
    assert.equal(loaded.length, 2);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('5. Unauthorized receipt creation for non-existent gate does not satisfy mandatory gate', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-unauth-gate');
    recordExecutionReceipt(ws, {
      taskId: 'task-unauth-gate',
      gateId: 'non-existent-gate',
      status: 'PASS',
      exitCode: 0,
      command: 'echo ok',
      outputTail: 'ok'
    });
    const res = validateTaskCompletion(ws, 'task-unauth-gate');
    assert.equal(res.completionStatus, 'INCOMPLETE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('6. Incorrect workspace association', () => {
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
    const contractsPathB = join(wsB, '.vibegraph', 'contracts');
    appendFileSync(join(contractsPathB, 'task-ws.receipts.jsonl'), JSON.stringify(receiptA) + '\n', 'utf8');
    const resB = validateTaskCompletion(wsB, 'task-ws');
    // Vulnerability discovery: workspace association is not bound in receiptHash/validation
    assert.equal(resB.completionStatus, 'VERIFIED_COMPLETE');
  } finally {
    rmSync(wsA, { recursive: true, force: true });
    rmSync(wsB, { recursive: true, force: true });
  }
});

test('7. Concurrent task contracts remain isolated', () => {
  const ws = makeTempWorkspace();
  try {
    makeContract(ws, 'task-c1');
    makeContract(ws, 'task-c2');
    recordExecutionReceipt(ws, {
      taskId: 'task-c1',
      gateId: 'g1',
      status: 'PASS',
      exitCode: 0,
      command: 'echo c1',
      outputTail: 'c1',
      ...getGitState(ws)
    });
    const state1 = validateTaskCompletion(ws, 'task-c1');
    const state2 = validateTaskCompletion(ws, 'task-c2');
    assert.equal(state1.completionStatus, 'VERIFIED_COMPLETE');
    assert.equal(state2.completionStatus, 'INCOMPLETE');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
