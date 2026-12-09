import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync, execSync } from 'node:child_process';
import { registerTaskContract, recordExecutionReceipt, getGitState } from '../mcp-server/dist/enforcement.js';

function runHook(payload) {
  const res = spawnSync('node', [join(import.meta.dirname, '..', 'mcp-server', 'dist', 'hook-handler.js'), 'PreToolUse'], {
    input: JSON.stringify(payload),
    encoding: 'utf8'
  });
  return JSON.parse(res.stdout.trim());
}

test('Recovery policy allows diagnostics, denies arbitrary writes, protected contracts, wrong gateId, and run_command when BLOCKED', () => {
  const ws = mkdtempSync(join(tmpdir(), 'vg-rec-test-'));
  try {
    execSync('git init', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: ws, stdio: 'ignore' });
    execSync('git config user.name "Test"', { cwd: ws, stdio: 'ignore' });
    writeFileSync(join(ws, 'init.txt'), 'init\n', 'utf8');
    execSync('git add init.txt && git commit -m "init"', { cwd: ws, stdio: 'ignore' });

    const convId = 'conv-rec-001';
    registerTaskContract({
      taskId: convId,
      projectDir: ws,
      scope: 'Recovery test',
      mandatoryRequirements: ['Gate 1'],
      gates: [
        { gateId: 'g1', title: 'Gate 1', mandatory: true, dependsOn: [], tool: 'run_gate_check', requiredArtifacts: ['needed.txt'] },
        { gateId: 'g2', title: 'Gate 2', mandatory: true, dependsOn: ['g1'], tool: 'run_gate_check' }
      ]
    });
    // Record FAIL on g1 so getNextAuthorizedAction returns BLOCKED
    recordExecutionReceipt(ws, {
      taskId: convId,
      gateId: 'g1',
      status: 'FAIL',
      exitCode: 1,
      command: 'echo fail',
      outputTail: 'fail',
      ...getGitState(ws)
    });
    writeFileSync(join(ws, '.vibegraph', 'hook-mode.json'), '{"mode":"ENFORCEMENT"}', 'utf8');

    // 1. Diagnostic read_file -> allow
    const diag = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'read_file', args: { Path: join(ws, 'init.txt') } } });
    assert.equal(diag.decision, 'allow');

    // 2. Arbitrary write_file -> deny
    const arb = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'write_file', args: { Path: join(ws, 'arbitrary.txt') } } });
    assert.equal(arb.decision, 'deny');

    // 3. Protected .vibegraph/contracts/ write_file -> deny
    const prot = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'write_file', args: { Path: join(ws, '.vibegraph', 'contracts', 'needed.txt') } } });
    assert.equal(prot.decision, 'deny');

    // 4. run_command -> deny
    const cmd = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'run_command', args: { CommandLine: 'echo hi' } } });
    assert.equal(cmd.decision, 'deny');

    // 5. run_gate_check with wrong gateId -> deny
    const wrongGate = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'run_gate_check', args: { gateId: 'g2' } } });
    assert.equal(wrongGate.decision, 'deny');

    // 6. run_gate_check with authorized gateId g1 -> allow
    const rightGate = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'run_gate_check', args: { gateId: 'g1' } } });
    assert.equal(rightGate.decision, 'allow');

    // 7. call_mcp_tool wrapper with authorized vibegraph_vibegraph + run_gate_check + g1 -> allow
    const mcpRight = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'call_mcp_tool', args: { ServerName: 'vibegraph_vibegraph', ToolName: 'run_gate_check', Arguments: { gateId: 'g1' } } } });
    assert.equal(mcpRight.decision, 'allow');

    // 8. call_mcp_tool wrapper with wrong ServerName -> deny
    const mcpWrongServer = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'call_mcp_tool', args: { ServerName: 'other_server', ToolName: 'run_gate_check', Arguments: { gateId: 'g1' } } } });
    assert.equal(mcpWrongServer.decision, 'deny');

    // 9. call_mcp_tool wrapper with wrong ToolName -> deny
    const mcpWrongTool = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'call_mcp_tool', args: { ServerName: 'vibegraph_vibegraph', ToolName: 'register_task_contract', Arguments: {} } } });
    assert.equal(mcpWrongTool.decision, 'deny');

    // 10. call_mcp_tool wrapper with wrong gateId -> deny
    const mcpWrongGate = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'call_mcp_tool', args: { ServerName: 'vibegraph_vibegraph', ToolName: 'run_gate_check', Arguments: { gateId: 'g2' } } } });
    assert.equal(mcpWrongGate.decision, 'deny');

    // 11. call_mcp_tool wrapper with malformed/missing Arguments -> deny
    const mcpMalformed = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'call_mcp_tool', args: { ServerName: 'vibegraph_vibegraph', ToolName: 'run_gate_check' } } });
    assert.equal(mcpMalformed.decision, 'deny');

    // 12. write_file to authorized requiredArtifacts ('needed.txt') -> allow
    const rightWrite = runHook({ cwd: ws, workspacePaths: [ws], conversationId: convId, hookEventName: 'PreToolUse', toolCall: { name: 'write_file', args: { Path: join(ws, 'needed.txt') } } });
    assert.equal(rightWrite.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
