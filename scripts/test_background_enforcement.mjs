import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerTaskContract, recordExecutionReceipt, validateTaskCompletion } from '../mcp-server/dist/enforcement.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const DAEMON_JS = path.join(ROOT, 'mcp-server', 'dist', 'daemon.js');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_bg_'));

try {
  execSync('git init', { cwd: tmpDir, stdio: 'ignore' });
  execSync('git config user.email "test@vibegraph.local"', { cwd: tmpDir, stdio: 'ignore' });
  execSync('git config user.name "VibeGraph Test"', { cwd: tmpDir, stdio: 'ignore' });
  fs.writeFileSync(path.join(tmpDir, 'app.ts'), 'export const x = 1;\n');
  execSync('git add app.ts && git commit -m "init"', { cwd: tmpDir, stdio: 'ignore' });

  registerTaskContract({
    taskId: 'bg-test-1',
    projectDir: tmpDir,
    scope: 'Background daemon stale detection test',
    mandatoryRequirements: ['req-build'],
    gates: [{ gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'echo ok' }],
  });

  const sha = execSync('git rev-parse --short HEAD', { cwd: tmpDir }).toString('utf8').trim();
  recordExecutionReceipt(tmpDir, {
    taskId: 'bg-test-1',
    gateId: 'g-build',
    tool: 'run_gate_check',
    command: 'echo ok',
    projectDir: tmpDir,
    gitCommit: sha,
    gitDirty: false,
    timestamp: new Date().toISOString(),
    durationMs: 10,
    exitCode: 0,
    status: 'PASS',
    artifactHashes: {},
  });

  const before = validateTaskCompletion(tmpDir, 'bg-test-1');

  const daemon = spawn('node', [DAEMON_JS, tmpDir], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 400));

  // Modify file WITHOUT calling any MCP tool
  fs.writeFileSync(path.join(tmpDir, 'app.ts'), 'export const x = 2;\n');
  await new Promise((r) => setTimeout(r, 500));

  const statusJson = JSON.parse(fs.readFileSync(path.join(tmpDir, '.vibegraph', 'daemon-status.json'), 'utf8'));
  const after = validateTaskCompletion(tmpDir, 'bg-test-1');

  daemon.kill('SIGTERM');
  console.log(JSON.stringify({
    beforeStatus: before.completionStatus,
    daemonObservedEvents: statusJson.eventsObserved,
    daemonGateState: statusJson.contracts['bg-test-1']?.['g-build']?.status,
    afterStatus: after.completionStatus,
    passed: before.completionStatus === 'VERIFIED_COMPLETE' && after.completionStatus === 'INCOMPLETE' && statusJson.eventsObserved > 0,
  }, null, 2));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
