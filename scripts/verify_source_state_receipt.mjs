import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const serverPath = resolve('C:/Users/rehan/Desktop/vg_live_test/candidate_repo/mcp-server/dist/index.js');

async function callTool(client, name, args) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? '{}';
  return JSON.parse(text);
}

async function main() {
  const transport = new StdioClientTransport({
    command: 'node',
    args: [serverPath],
  });
  const client = new Client({ name: 'vg-receipt-regression', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);

  const gitDir = mkdtempSync(join(tmpdir(), 'vg-git-receipt-'));
  const nonGitDir = mkdtempSync(join(tmpdir(), 'vg-nongit-receipt-'));

  try {
    // Initialize clean git repo
    execSync('git init', { cwd: gitDir, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: gitDir, stdio: 'ignore' });
    execSync('git config user.name "Test"', { cwd: gitDir, stdio: 'ignore' });
    writeFileSync(join(gitDir, 'README.md'), 'init\n', 'utf8');
    execSync('git add README.md && git commit -m "init"', { cwd: gitDir, stdio: 'ignore' });

    const taskId = 'regression-source-state-001';
    const cmd = `node -e "if(!require('fs').existsSync('needed.txt'))process.exit(1)"`;

    // 1. Register fresh task contract
    const contract = await callTool(client, 'register_task_contract', {
      taskId,
      projectDir: gitDir,
      scope: 'Source-state receipt integration regression',
      mandatoryRequirements: ['Create needed.txt', 'Pass check_needed'],
      gates: [{
        gateId: 'check_needed',
        title: 'Check needed.txt',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: cmd,
        requiredArtifacts: ['needed.txt'],
      }],
    });
    assert.ok(contract.contractHash, 'Contract should have contractHash');

    // 2. Execute genuinely failing mandatory gate
    const failRun = await callTool(client, 'run_gate_check', {
      projectDir: gitDir,
      command: cmd,
      preset: 'hexagon',
      stepNumber: 1,
      taskId,
      gateId: 'check_needed',
    });
    assert.equal(failRun.passed, false, 'Initial gate run should fail');

    // 3. Perform authorized correction
    writeFileSync(join(gitDir, 'needed.txt'), 'ok\n', 'utf8');

    // 4. Execute run_gate_check again
    const passRun = await callTool(client, 'run_gate_check', {
      projectDir: gitDir,
      command: cmd,
      preset: 'hexagon',
      stepNumber: 2,
      taskId,
      gateId: 'check_needed',
    });
    assert.equal(passRun.passed, true, 'Retry gate run should pass');

    // 5 & 6. Inspect actual generated execution receipt
    const receiptsPath = join(gitDir, '.vibegraph', 'contracts', `${taskId}.receipts.jsonl`);
    const lines = readFileSync(receiptsPath, 'utf8').trim().split('\n').map(l => JSON.parse(l));
    const latestReceipt = lines[lines.length - 1];
    assert.equal(latestReceipt.verifiable, true, 'Receipt verifiable must be true');
    assert.equal(typeof latestReceipt.workingTreeDigest, 'string', 'Receipt workingTreeDigest must be populated');
    assert.ok(latestReceipt.workingTreeDigest.length > 0, 'Receipt workingTreeDigest must be non-empty');

    // 7 & 8. Execute validate_task_completion -> VERIFIED_COMPLETE
    const valid = await callTool(client, 'validate_task_completion', { projectDir: gitDir, taskId });
    assert.equal(valid.completionStatus, 'VERIFIED_COMPLETE', `Expected VERIFIED_COMPLETE, got ${JSON.stringify(valid)}`);

    // 9. Modify relevant source state -> STALE
    writeFileSync(join(gitDir, 'needed.txt'), 'modified\n', 'utf8');
    const stale = await callTool(client, 'validate_task_completion', { projectDir: gitDir, taskId });
    assert.equal(stale.gateStates.check_needed.status, 'STALE', `Expected STALE, got ${JSON.stringify(stale)}`);

    // 10. Non-git directory -> FAILED (Source-state unverifiable)
    const nonGitTaskId = 'regression-nongit-001';
    await callTool(client, 'register_task_contract', {
      taskId: nonGitTaskId,
      projectDir: nonGitDir,
      scope: 'Non-git unverifiable test',
      mandatoryRequirements: ['Pass check'],
      gates: [{
        gateId: 'check_ok',
        title: 'Check ok',
        mandatory: true,
        dependsOn: [],
        tool: 'run_gate_check',
        command: 'node -e "process.exit(0)"',
      }],
    });
    await callTool(client, 'run_gate_check', {
      projectDir: nonGitDir,
      command: 'node -e "process.exit(0)"',
      preset: 'hexagon',
      stepNumber: 1,
      taskId: nonGitTaskId,
      gateId: 'check_ok',
    });
    const nonGitValid = await callTool(client, 'validate_task_completion', { projectDir: nonGitDir, taskId: nonGitTaskId });
    assert.equal(nonGitValid.completionStatus, 'FAILED', 'Non-git directory must fail completion validation');
    assert.ok(
      nonGitValid.reasons.some(r => r.includes('Source-state unverifiable')),
      `Expected Source-state unverifiable reason, got ${JSON.stringify(nonGitValid)}`
    );

    console.log(JSON.stringify({
      ok: true,
      latestReceipt: {
        receiptId: latestReceipt.receiptId,
        gitCommit: latestReceipt.gitCommit,
        gitDirty: latestReceipt.gitDirty,
        verifiable: latestReceipt.verifiable,
        workingTreeDigest: latestReceipt.workingTreeDigest,
      },
      verifiedStatus: valid.completionStatus,
      staleStatus: stale.gateStates.check_needed.status,
      nonGitStatus: nonGitValid.completionStatus,
    }, null, 2));
  } finally {
    await client.close();
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(nonGitDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
