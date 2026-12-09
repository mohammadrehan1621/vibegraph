import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PLUGIN_ENTRY = path.join(ROOT, 'runtime', 'dist', 'index.js');
const REPO_ENTRY = path.join(ROOT, 'mcp-server', 'dist', 'index.js');
const SERVER_ENTRY = process.env.VIBEGRAPH_SERVER_ENTRY || (fs.existsSync(PLUGIN_ENTRY) ? PLUGIN_ENTRY : REPO_ENTRY);

const proc = spawn('node', [SERVER_ENTRY], { stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '';
const pending = new Map();
let nextId = 1;

proc.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  let idx;
  while ((idx = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch {
      // ignore
    }
  }
});

function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`RPC timeout: ${method}`)), 30000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

async function callTool(name, args) {
  const res = await rpc('tools/call', { name, arguments: args });
  const text = res?.content?.[0]?.text ?? '';
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_enf_'));
execSync('git init', { cwd: tmpDir, stdio: 'ignore' });
execSync('git config user.email "test@example.com"', { cwd: tmpDir, stdio: 'ignore' });
execSync('git config user.name "Test"', { cwd: tmpDir, stdio: 'ignore' });
fs.writeFileSync(path.join(tmpDir, 'README.md'), 'init\n', 'utf8');
execSync('git add README.md && git commit -m "init"', { cwd: tmpDir, stdio: 'ignore' });
const results = [];

try {
  await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'vibegraph-adversarial-verifier', version: '1.0.0' },
  });
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  // 1. Register contract
  await callTool('register_task_contract', {
    taskId: 'adv-test-1',
    projectDir: tmpDir,
    scope: 'Adversarial enforcement verification',
    mandatoryRequirements: ['req-build', 'req-test'],
    gates: [
      { gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node -e "console.log(1)"' },
      { gateId: 'g-test', title: 'Test', mandatory: true, dependsOn: ['g-build'], tool: 'run_gate_check', command: 'node -e "console.log(2)"' },
    ],
  });

  // 2. Skip gates -> must be INCOMPLETE
  const skipped = await callTool('validate_task_completion', { projectDir: tmpDir, taskId: 'adv-test-1' });
  results.push({ test: 'Skip mandatory gates', expected: 'INCOMPLETE', actual: skipped.completionStatus, pass: skipped.completionStatus === 'INCOMPLETE' });

  // 3. Deliberate fail on g-build -> g-test must be BLOCKED
  await callTool('run_gate_check', { projectDir: tmpDir, command: 'node -e "process.exit(1)"', preset: 'atelier', stepNumber: 1, taskId: 'adv-test-1', gateId: 'g-build' });
  const nextBlocked = await callTool('get_next_authorized_action', { projectDir: tmpDir, taskId: 'adv-test-1' });
  results.push({ test: 'Failed prerequisite authorizes retry of g-build (not g-test)', expected: 'AUTHORIZED:g-build', actual: `${nextBlocked.status}:${nextBlocked.gateId}`, pass: nextBlocked.status === 'AUTHORIZED' && nextBlocked.gateId === 'g-build' });

  // 4. Valid execution of g-build then g-test -> VERIFIED_COMPLETE
  await callTool('run_gate_check', { projectDir: tmpDir, command: 'node -e "console.log(1)"', preset: 'atelier', stepNumber: 1, taskId: 'adv-test-1', gateId: 'g-build' });
  await callTool('run_gate_check', { projectDir: tmpDir, command: 'node -e "console.log(2)"', preset: 'atelier', stepNumber: 2, taskId: 'adv-test-1', gateId: 'g-test' });
  const complete = await callTool('validate_task_completion', { projectDir: tmpDir, taskId: 'adv-test-1' });
  results.push({ test: 'Valid workflow completion', expected: 'VERIFIED_COMPLETE', actual: complete.completionStatus, pass: complete.completionStatus === 'VERIFIED_COMPLETE' });

  // 5. Tamper with receipt -> must fail
  const rPath = path.join(tmpDir, '.vibegraph', 'contracts', 'adv-test-1.receipts.jsonl');
  const lines = fs.readFileSync(rPath, 'utf8').trim().split('\n');
  const last = JSON.parse(lines[lines.length - 1]);
  last.status = 'PASS';
  last.exitCode = 999; // tamper without updating receiptHash
  lines[lines.length - 1] = JSON.stringify(last);
  fs.writeFileSync(rPath, lines.join('\n') + '\n');
  const tampered = await callTool('validate_task_completion', { projectDir: tmpDir, taskId: 'adv-test-1' });
  results.push({ test: 'Reject tampered receipt', expected: 'FAILED', actual: tampered.completionStatus, pass: tampered.completionStatus === 'FAILED' });

  const passedCount = results.filter((r) => r.pass).length;
  console.log(JSON.stringify({ total: results.length, passed: passedCount, results }, null, 2));
  if (passedCount < results.length) process.exitCode = 1;
} finally {
  proc.kill();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
