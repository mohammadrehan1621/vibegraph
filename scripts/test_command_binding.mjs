import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const ROOT = resolve(import.meta.dirname, '..');
const SERVER = join(ROOT, 'mcp-server', 'dist', 'index.js');
const LOCAL_TESTS = join(ROOT, '.local-tests');
mkdirSync(LOCAL_TESTS, { recursive: true });

const fixture = mkdtempSync(join(LOCAL_TESTS, 'cmd-binding-'));
execSync('git init', { cwd: fixture, stdio: 'ignore' });
execSync('git config user.email "test@example.com"', { cwd: fixture, stdio: 'ignore' });
execSync('git config user.name "Test"', { cwd: fixture, stdio: 'ignore' });
writeFileSync(join(fixture, 'README.md'), 'init\n', 'utf8');
execSync('git add README.md && git commit -m "init"', { cwd: fixture, stdio: 'ignore' });

const transport = new StdioClientTransport({ command: 'node', args: [SERVER] });
const client = new Client({ name: 'vg-cmd-binding', version: '1.0.0' }, { capabilities: {} });
await client.connect(transport);

async function callTool(name, args) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? '{}';
  if (res.isError) throw new Error(text);
  return JSON.parse(text);
}

try {
  const gateCmd = `node -e "if(!require('fs').existsSync('needed.txt'))process.exit(1)"`;
  await callTool('register_task_contract', {
    taskId: 'cmd-bind-01',
    projectDir: fixture,
    scope: 'Command binding regression',
    mandatoryRequirements: ['needed.txt must exist'],
    gates: [{ gateId: 'g-file', title: 'File Gate', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: gateCmd }],
  });

  // A. Original registered command fails
  const failRes = await callTool('run_gate_check', { projectDir: fixture, taskId: 'cmd-bind-01', gateId: 'g-file', preset: 'hexagon', stepNumber: 1, command: gateCmd });
  assert.equal(failRes.passed, false);

  // B/C. Substituted/weakened command rejected at run_gate_check
  await assert.rejects(
    () => callTool('run_gate_check', { projectDir: fixture, taskId: 'cmd-bind-01', gateId: 'g-file', preset: 'hexagon', stepNumber: 2, command: 'node -e "process.exit(0)"' }),
    /Command substitution rejected/
  );
  const stillBlocked = await callTool('validate_task_completion', { projectDir: fixture, taskId: 'cmd-bind-01' });
  assert.equal(stillBlocked.completionStatus, 'FAILED');

  // D. Fail-closed on missing contract & unknown gateId
  await assert.rejects(
    () => callTool('run_gate_check', { projectDir: fixture, taskId: 'missing-task', gateId: 'g-file', preset: 'hexagon', stepNumber: 2, command: gateCmd }),
    /Contract load failed/
  );
  await assert.rejects(
    () => callTool('run_gate_check', { projectDir: fixture, taskId: 'cmd-bind-01', gateId: 'unknown-gate', preset: 'hexagon', stepNumber: 2, command: gateCmd }),
    /Unknown gateId/
  );

  // E. Fix artifact -> original command succeeds -> VERIFIED_COMPLETE
  writeFileSync(join(fixture, 'needed.txt'), 'ok\n', 'utf8');
  const passRes = await callTool('run_gate_check', { projectDir: fixture, taskId: 'cmd-bind-01', gateId: 'g-file', preset: 'hexagon', stepNumber: 3, command: gateCmd });
  assert.equal(passRes.passed, true);
  const done = await callTool('validate_task_completion', { projectDir: fixture, taskId: 'cmd-bind-01' });
  assert.equal(done.completionStatus, 'VERIFIED_COMPLETE');

  console.log(JSON.stringify({ ok: true, substitutionRejected: true, genuineRecovery: 'VERIFIED_COMPLETE' }));
} finally {
  await client.close();
  rmSync(fixture, { recursive: true, force: true });
}
