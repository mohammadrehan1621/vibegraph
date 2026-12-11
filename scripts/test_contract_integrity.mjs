import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const ROOT = resolve(import.meta.dirname, '..');
const SERVER = join(ROOT, 'mcp-server', 'dist', 'index.js');
const CLI = join(ROOT, 'mcp-server', 'dist', 'cli.js');
const LOCAL_TESTS = join(ROOT, '.local-tests');
mkdirSync(LOCAL_TESTS, { recursive: true });

const fixture = mkdtempSync(join(LOCAL_TESTS, 'contract-integrity-'));
execSync('git init', { cwd: fixture, stdio: 'ignore' });
execSync('git config user.email "test@example.com"', { cwd: fixture, stdio: 'ignore' });
execSync('git config user.name "Test"', { cwd: fixture, stdio: 'ignore' });
writeFileSync(join(fixture, 'README.md'), 'init\n', 'utf8');
execSync('git add README.md && git commit -m "init"', { cwd: fixture, stdio: 'ignore' });

const transport = new StdioClientTransport({ command: 'node', args: [SERVER] });
const client = new Client({ name: 'vg-contract-integrity', version: '1.0.0' }, { capabilities: {} });
await client.connect(transport);

async function callTool(name, args) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? '{}';
  if (res.isError) throw new Error(text);
  return JSON.parse(text);
}

try {
  const invalidCases = [
    ['empty taskId', { taskId: '', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['whitespace taskId', { taskId: '   ', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['unsafe taskId', { taskId: '../escape', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['empty gates', { taskId: 't-empty-gates', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [] }],
    ['no mandatory gates', { taskId: 't-no-mand', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: false, dependsOn: [], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['empty mandatoryRequirements', { taskId: 't-no-reqs', projectDir: fixture, scope: 's', mandatoryRequirements: [], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['duplicate gateId', { taskId: 't-dup-gate', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo 1' }, { gateId: 'g1', title: 'G2', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo 2' }] }],
    ['missing dependency', { taskId: 't-missing-dep', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: ['nope'], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['self dependency', { taskId: 't-self-dep', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: ['g1'], tool: 'run_gate_check', command: 'echo ok' }] }],
    ['circular dependency', { taskId: 't-cycle', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: ['g2'], tool: 'run_gate_check', command: 'echo 1' }, { gateId: 'g2', title: 'G2', mandatory: true, dependsOn: ['g1'], tool: 'run_gate_check', command: 'echo 2' }] }],
    ['empty command', { taskId: 't-no-cmd', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: '   ' }] }],
  ];

  for (const [label, payload] of invalidCases) {
    await assert.rejects(() => callTool('register_task_contract', payload), /Invalid task contract/, `Expected rejection for ${label}`);
  }
  assert.equal(existsSync(join(fixture, '.vibegraph', 'contracts')), false, 'Rejected registrations must not create .vibegraph/contracts');

  // Persisted invalid contract cannot reach VERIFIED_COMPLETE
  mkdirSync(join(fixture, '.vibegraph', 'contracts'), { recursive: true });
  writeFileSync(
    join(fixture, '.vibegraph', 'contracts', 'legacy-empty.contract.json'),
    JSON.stringify({ taskId: 'legacy-empty', projectDir: fixture, scope: 's', mandatoryRequirements: ['r'], gates: [], contractHash: 'fake' }),
    'utf8'
  );
  const legacyVal = await callTool('validate_task_completion', { projectDir: fixture, taskId: 'legacy-empty' });
  assert.equal(legacyVal.completionStatus, 'FAILED', 'Persisted invalid contract must return FAILED');

  // Valid failed-gate recovery via CLI + MCP (same registered command, controlled artifact state)
  const recCmd = `node -e "if(!require('fs').existsSync('rec.txt'))process.exit(1)"`;
  execSync(`node "${CLI}" register "${fixture}" valid-rec "Recovery test" "node -e \\"if(!require('fs').existsSync('rec.txt'))process.exit(1)\\""`, { stdio: 'ignore' });
  const failRes = await callTool('run_gate_check', { projectDir: fixture, taskId: 'valid-rec', gateId: 'g-1', preset: 'hexagon', stepNumber: 1, command: recCmd });
  assert.equal(failRes.passed, false);
  const valFail = await callTool('validate_task_completion', { projectDir: fixture, taskId: 'valid-rec' });
  assert.equal(valFail.completionStatus, 'FAILED');
  writeFileSync(join(fixture, 'rec.txt'), 'ok\n', 'utf8');
  const passRes = await callTool('run_gate_check', { projectDir: fixture, taskId: 'valid-rec', gateId: 'g-1', preset: 'hexagon', stepNumber: 2, command: recCmd });
  assert.equal(passRes.passed, true);
  const valPass = await callTool('validate_task_completion', { projectDir: fixture, taskId: 'valid-rec' });
  assert.equal(valPass.completionStatus, 'VERIFIED_COMPLETE');

  console.log(JSON.stringify({ ok: true, invalidCasesRejected: invalidCases.length, legacyBlocked: true, recoveryPassed: true }));
} finally {
  await client.close();
  rmSync(fixture, { recursive: true, force: true });
}
