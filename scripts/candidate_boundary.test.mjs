import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync, execSync } from 'node:child_process';
import { registerTaskContract, recordExecutionReceipt, getGitState } from '../mcp-server/dist/enforcement.js';

function runHook(event, payload) {
  const res = spawnSync('node', [join(import.meta.dirname, '..', 'mcp-server', 'dist', 'hook-handler.js'), event], {
    input: JSON.stringify(payload),
    encoding: 'utf8'
  });
  return JSON.parse(res.stdout.trim());
}

test('Boundary & Complete Recovery Sequence: outside workspace, traversal, protected paths, and Stop gate', () => {
  const ws = mkdtempSync(join(tmpdir(), 'vg-bnd-test-'));
  try {
    execSync('git init', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.name "Test"', { cwd: ws, stdio: 'ignore' });
    writeFileSync(join(ws, 'init.txt'), 'init\n', 'utf8');
    execSync('git add init.txt && git commit -m "init"', { cwd: ws, stdio: 'ignore' });

    const convId = 'conv-bnd-001';
    registerTaskContract({
      taskId: convId,
      projectDir: ws,
      scope: 'Boundary & recovery test',
      mandatoryRequirements: ['Gate 1'],
      gates: [
        { gateId: 'g1', title: 'Gate 1', mandatory: true, dependsOn: [], tool: 'run_gate_check', requiredArtifacts: ['needed.txt'] }
      ]
    });
    writeFileSync(join(ws, '.vibegraph', 'hook-mode.json'), '{"mode":"ENFORCEMENT"}', 'utf8');

    // 1. Outside workspace -> deny
    const outside = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: convId, toolCall: { name: 'write_file', args: { Path: 'C:\\Windows\\Temp\\escape.txt' } } });
    assert.equal(outside.decision, 'deny');

    // 2. Path traversal -> deny
    const traversal = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: convId, toolCall: { name: 'write_file', args: { Path: join(ws, '..', 'escape.txt') } } });
    assert.equal(traversal.decision, 'deny');

    // 3. Protected hook-mode.json -> deny
    const protMode = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: convId, toolCall: { name: 'write_file', args: { Path: join(ws, '.vibegraph', 'hook-mode.json') } } });
    assert.equal(protMode.decision, 'deny');

    // 4. Failed gate -> premature Stop -> decision: 'continue'
    recordExecutionReceipt(ws, { taskId: convId, gateId: 'g1', status: 'FAIL', exitCode: 1, command: 'echo fail', outputTail: 'fail', ...getGitState(ws) });
    const stopFail = runHook('Stop', { cwd: ws, workspacePaths: [ws], conversationId: convId });
    assert.equal(stopFail.decision, 'continue');

    // 4b. Operator cancellation (USER_CANCELED) -> permits termination
    const stopCancel = runHook('Stop', { cwd: ws, workspacePaths: [ws], conversationId: convId, terminationReason: 'USER_CANCELED' });
    assert.equal(stopCancel.decision, 'allow');

    // 4c. Bounded continuation limit (continuationActive + executionNum >= 3) -> permits termination
    const stopLoopGuard = runHook('Stop', { cwd: ws, workspacePaths: [ws], conversationId: convId, continuationActive: true, executionNum: 3 });
    assert.equal(stopLoopGuard.decision, 'allow');

    // 4d. Unmanaged conversation -> unaffected
    const stopUnmanaged = runHook('Stop', { cwd: ws, workspacePaths: [ws], conversationId: 'conv-unmanaged-xyz' });
    assert.equal(stopUnmanaged.decision, 'allow');

    // 5. Authorized diagnostic + scoped correction + MCP retry -> PASS -> Stop decision: 'allow'
    const diag = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: convId, toolCall: { name: 'read_file', args: { Path: join(ws, 'init.txt') } } });
    assert.equal(diag.decision, 'allow');

    const corr = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: convId, toolCall: { name: 'write_file', args: { Path: join(ws, 'needed.txt') } } });
    assert.equal(corr.decision, 'allow');

    const retry = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: convId, toolCall: { name: 'call_mcp_tool', args: { ServerName: 'vibegraph_vibegraph', ToolName: 'run_gate_check', Arguments: { gateId: 'g1' } } } });
    assert.equal(retry.decision, 'allow');

    recordExecutionReceipt(ws, { taskId: convId, gateId: 'g1', status: 'PASS', exitCode: 0, command: 'echo ok', outputTail: 'ok', ...getGitState(ws) });
    const stopPass = runHook('Stop', { cwd: ws, workspacePaths: [ws], conversationId: convId });
    assert.equal(stopPass.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('Missing and empty requiredArtifacts do not grant arbitrary write permission', () => {
  const ws = mkdtempSync(join(tmpdir(), 'vg-reqart-'));
  try {
    execSync('git init', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.name "Test"', { cwd: ws, stdio: 'ignore' });
    writeFileSync(join(ws, 'init.txt'), 'init\n', 'utf8');
    execSync('git add init.txt && git commit -m "init"', { cwd: ws, stdio: 'ignore' });

    // Missing requiredArtifacts
    registerTaskContract({
      taskId: 'conv-missing',
      projectDir: ws,
      scope: 'Missing requiredArtifacts',
      mandatoryRequirements: ['G1'],
      gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'write_file' }]
    });
    writeFileSync(join(ws, '.vibegraph', 'hook-mode.json'), '{"mode":"ENFORCEMENT"}', 'utf8');
    const resMissing = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: 'conv-missing', toolCall: { name: 'write_file', args: { Path: join(ws, 'any.txt') } } });
    assert.equal(resMissing.decision, 'deny');

    // Empty requiredArtifacts
    registerTaskContract({
      taskId: 'conv-empty',
      projectDir: ws,
      scope: 'Empty requiredArtifacts',
      mandatoryRequirements: ['G1'],
      gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'write_file', requiredArtifacts: [] }]
    });
    const resEmpty = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: 'conv-empty', toolCall: { name: 'write_file', args: { Path: join(ws, 'any.txt') } } });
    assert.equal(resEmpty.decision, 'deny');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('Windows junction pointing outside workspace is denied', () => {
  const ws = mkdtempSync(join(tmpdir(), 'vg-junc-ws-'));
  const outside = mkdtempSync(join(tmpdir(), 'vg-junc-out-'));
  try {
    execSync('git init', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.name "Test"', { cwd: ws, stdio: 'ignore' });
    writeFileSync(join(ws, 'init.txt'), 'init\n', 'utf8');
    execSync('git add init.txt && git commit -m "init"', { cwd: ws, stdio: 'ignore' });

    const juncPath = join(ws, 'escape_link');
    execSync(`cmd /c mklink /J "${juncPath}" "${outside}"`, { stdio: 'ignore' });

    registerTaskContract({
      taskId: 'conv-junc',
      projectDir: ws,
      scope: 'Junction test',
      mandatoryRequirements: ['G1'],
      gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'write_file', requiredArtifacts: ['needed.txt'] }]
    });
    writeFileSync(join(ws, '.vibegraph', 'hook-mode.json'), '{"mode":"ENFORCEMENT"}', 'utf8');

    const resJunc = runHook('PreToolUse', { cwd: ws, workspacePaths: [ws], conversationId: 'conv-junc', toolCall: { name: 'write_file', args: { Path: join(juncPath, 'needed.txt') } } });
    assert.equal(resJunc.decision, 'deny');
  } finally {
    rmSync(ws, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});
