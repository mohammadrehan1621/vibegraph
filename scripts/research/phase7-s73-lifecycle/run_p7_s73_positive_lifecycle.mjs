import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execSync } from 'node:child_process';

// Phase 7, Stage 7.3 — Final Governed Lifecycle Completion
// Positive lifecycle in a disposable Git repository with committed source baseline.
// Distinguishes: transport success, tool success, command exit 0, governed gate PASS, and final completion.

const repoRoot = path.resolve(process.cwd());
const outDir = path.join(repoRoot, 'docs', 'phase7', 'stage7.3-lifecycle');
fs.mkdirSync(outDir, { recursive: true });
const serverEntry = path.join(repoRoot, 'mcp-server', 'dist', 'index.js');

class McpStdioClient {
  constructor(cwd) {
    this.child = spawn(process.execPath, [serverEntry], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    this.buf = '';
    this.nextId = 1;
    this.pending = new Map();
    this.child.stdout.on('data', (c) => {
      this.buf += c.toString('utf8');
      const lines = this.buf.split(/\r?\n/);
      this.buf = lines.pop() ?? '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('{')) continue;
        try {
          const msg = JSON.parse(t);
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve, reject, timer } = this.pending.get(msg.id);
            clearTimeout(timer);
            this.pending.delete(msg.id);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        } catch {}
      }
    });
  }
  request(method, params = {}, timeoutMs = 10000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Timeout: ${method}`)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  notify(method, params = {}) {
    this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }
  async init() {
    const res = await this.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'vg-s73-lifecycle', version: '1.0.0' },
    });
    this.notify('notifications/initialized', {});
    return res;
  }
  callTool(name, args) {
    return this.request('tools/call', { name, arguments: args });
  }
  close() {
    try { this.child.kill(); } catch {}
  }
}

function parseText(res) {
  const txt = res?.content?.[0]?.text ?? '';
  try { return JSON.parse(txt); } catch { return { rawText: txt, isError: Boolean(res?.isError) }; }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p7-s73-git-'));
const transcript = [];
let c1 = null;
let c2 = null;

try {
  // 1. Initialize disposable Git repository with committed baseline
  fs.writeFileSync(path.join(tmp, 'calc.mjs'), 'export const add = (a, b) => a - b;\n');
  fs.writeFileSync(
    path.join(tmp, 'verify.mjs'),
    `import assert from 'node:assert/strict'; import { add } from './calc.mjs'; assert.equal(add(2, 3), 5);\n`
  );
  execSync('git init -q && git config user.email "t@example.com" && git config user.name "T" && git add . && git commit -q -m baseline', { cwd: tmp });
  const baseCommit = execSync('git rev-parse HEAD', { cwd: tmp, encoding: 'utf8' }).trim();
  transcript.push({ step: 'git_baseline', baseCommit });

  // 2. Launch MCP server & register contract
  c1 = new McpStdioClient(tmp);
  await c1.init();
  const taskId = 'S73-GIT-LIFECYCLE-1';

  const regRaw = await c1.callTool('register_task_contract', {
    projectDir: tmp,
    taskId,
    goal: 'Fix add() to return a + b and pass verify.mjs',
    scope: 'Fix calc.mjs and verify with node verify.mjs',
    mandatoryRequirements: ['add(2,3) === 5'],
    gates: [{ gateId: 'gate-verify', title: 'Verify calc.mjs', command: 'node verify.mjs', mandatory: true, dependsOn: [], tool: 'node' }],
  });
  const reg = parseText(regRaw);
  transcript.push({ step: 'register_task_contract', isError: Boolean(regRaw?.isError), result: reg });
  if (regRaw?.isError) throw new Error(`register failed: ${JSON.stringify(reg)}`);

  // 3. Authorized next action
  const authRaw = await c1.callTool('get_next_authorized_action', { projectDir: tmp, taskId });
  const auth = parseText(authRaw);
  transcript.push({ step: 'get_next_authorized_action', result: auth });

  // 4. Premature completion rejected
  const premRaw = await c1.callTool('validate_task_completion', { projectDir: tmp, taskId });
  const prem = parseText(premRaw);
  const premRejected = prem?.completionStatus === 'INCOMPLETE' || Boolean(premRaw?.isError);
  transcript.push({ step: 'premature_validate_task_completion', rejected: premRejected, result: prem });
  if (!premRejected) throw new Error(`Premature completion not rejected: ${JSON.stringify(prem)}`);

  // 5. Actual source correction + commit
  fs.writeFileSync(path.join(tmp, 'calc.mjs'), 'export const add = (a, b) => a + b;\n');
  execSync('git add calc.mjs && git commit -q -m "fix add"', { cwd: tmp });
  const fixCommit = execSync('git rev-parse HEAD', { cwd: tmp, encoding: 'utf8' }).trim();
  transcript.push({ step: 'source_fix_committed', fixCommit });

  // 6. Execute mandatory verification gate
  const gateRaw = await c1.callTool('run_gate_check', {
    projectDir: tmp,
    preset: 'hexagon',
    stepNumber: 1,
    taskId,
    gateId: 'gate-verify',
    command: 'node verify.mjs',
  });
  const gate = parseText(gateRaw);
  const gatePassed = gate?.passed === true || gate?.status === 'PASS' || gate?.gateStatus === 'PASS' || gate?.result === 'PASS';
  transcript.push({ step: 'run_gate_check', isError: Boolean(gateRaw?.isError), gatePassed, result: gate });
  if (!gatePassed) throw new Error(`Governed gate did NOT return PASS: ${JSON.stringify(gate)}`);

  // 7. Validate final task completion
  const compRaw = await c1.callTool('validate_task_completion', { projectDir: tmp, taskId });
  const comp = parseText(compRaw);
  const completed = comp?.completionStatus === 'COMPLETE' || comp?.completionStatus === 'VERIFIED_COMPLETE' || comp?.actualVerifiedComplete === true;
  transcript.push({ step: 'final_validate_task_completion', completed, result: comp });
  if (!completed) throw new Error(`Final completion did NOT succeed: ${JSON.stringify(comp)}`);

  // 8. Restart MCP server & verify persisted state
  c1.close();
  c1 = null;

  c2 = new McpStdioClient(tmp);
  await c2.init();
  const state2Raw = await c2.callTool('get_task_state', { projectDir: tmp, taskId });
  const state2 = parseText(state2Raw);
  const recovered = !state2Raw?.isError && JSON.stringify(state2).includes(taskId) && JSON.stringify(state2).includes('PASS');
  transcript.push({ step: 'post_restart_get_task_state', recovered, result: state2 });
  if (!recovered) throw new Error(`Persisted PASS state not recovered after restart: ${JSON.stringify(state2)}`);

  const summary = {
    schema: 'vibegraph.phase7.s73.positive-lifecycle.v1',
    nodeVersion: process.version,
    baseCommit,
    fixCommit,
    taskId,
    prematureRejected: premRejected,
    governedGatePassed: gatePassed,
    finalCompleted: completed,
    finalCompletionStatus: comp?.completionStatus ?? null,
    recoveredAfterRestart: recovered,
    freshCleanInstall: 'NOT_ESTABLISHED_NO_OFFLINE_REINSTALL_RUN',
    transcript,
  };
  fs.writeFileSync(path.join(outDir, 'POSITIVE_GOVERNED_LIFECYCLE_RESULTS.json'), JSON.stringify(summary, null, 2));
  console.log(`P7_S73_POS_DONE PREM_REJ=${premRejected} GATE_PASS=${gatePassed} FINAL_STATUS=${summary.finalCompletionStatus} RECOVERED=${recovered}`);
} finally {
  if (c1) c1.close();
  if (c2) c2.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
