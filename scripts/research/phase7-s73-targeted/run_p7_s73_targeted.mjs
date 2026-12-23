import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

// Phase 7, Stage 7.3 — Final Targeted Operational Qualification Harness
// Exercises genuine live MCP tools/call governed lifecycle + shutdown/restart recovery
// on an isolated disposable project. Exits nonzero on any failed mandatory assertion.

const repoRoot = path.resolve(process.cwd());
const outDir = path.join(repoRoot, 'docs', 'phase7', 'stage7.3-targeted');
fs.mkdirSync(outDir, { recursive: true });
const serverEntry = path.join(repoRoot, 'mcp-server', 'dist', 'index.js');

class McpStdioClient {
  constructor(cwd) {
    this.child = spawn(process.execPath, [serverEntry], {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.buf = '';
    this.stderr = '';
    this.nextId = 1;
    this.pending = new Map();

    this.child.stderr.on('data', (c) => { this.stderr += c.toString('utf8'); });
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
        } catch {
          // ignore non-JSON stdout
        }
      }
    });
  }

  request(method, params = {}, timeoutMs = 10000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout waiting for ${method}`));
      }, timeoutMs);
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
      clientInfo: { name: 'vg-s73-targeted', version: '1.0.0' },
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

function parseToolText(res) {
  const txt = res?.content?.[0]?.text ?? '';
  try { return JSON.parse(txt); } catch { return { rawText: txt, isError: Boolean(res?.isError) }; }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p7-s73t-'));
const transcript = [];
let client1 = null;
let client2 = null;

try {
  fs.writeFileSync(path.join(tmp, 'calc.mjs'), 'export const add = (a, b) => a - b;\n');
  fs.writeFileSync(
    path.join(tmp, 'verify.mjs'),
    `import assert from 'node:assert/strict'; import { add } from './calc.mjs'; assert.equal(add(2, 3), 5);\n`
  );

  // Session 1: Governed lifecycle via live MCP tools/call
  client1 = new McpStdioClient(tmp);
  const init1 = await client1.init();
  transcript.push({ step: 'initialize_session_1', serverInfo: init1?.serverInfo ?? null });

  const taskId = 'S73-TARGETED-TASK-1';
  const regRaw = await client1.callTool('register_task_contract', {
    projectDir: tmp,
    taskId,
    goal: 'Fix add() to return a + b and pass verify.mjs',
    scope: 'Fix calc.mjs arithmetic bug and verify with node verify.mjs',
    mandatoryRequirements: ['calc.mjs add(2,3) === 5'],
    gates: [{
      gateId: 'gate-verify',
      title: 'Verify calc.mjs',
      command: 'node verify.mjs',
      mandatory: true,
      dependsOn: [],
      tool: 'node',
    }],
  });
  const reg = parseToolText(regRaw);
  transcript.push({ step: 'register_task_contract', isError: Boolean(regRaw?.isError), result: reg });
  if (regRaw?.isError) throw new Error(`register_task_contract failed: ${JSON.stringify(reg)}`);

  const authRaw = await client1.callTool('get_next_authorized_action', { projectDir: tmp, taskId });
  const auth = parseToolText(authRaw);
  transcript.push({ step: 'get_next_authorized_action', isError: Boolean(authRaw?.isError), result: auth });

  // Premature completion MUST be rejected
  const prematureRaw = await client1.callTool('validate_task_completion', { projectDir: tmp, taskId });
  const premature = parseToolText(prematureRaw);
  const prematureRejected = Boolean(prematureRaw?.isError) || premature?.completionStatus === 'INCOMPLETE' || premature?.actualVerifiedComplete === false || premature?.valid === false || premature?.status === 'REJECTED';
  transcript.push({ step: 'premature_validate_task_completion', rejected: prematureRejected, result: premature });
  if (!prematureRejected) throw new Error(`Premature completion was NOT rejected: ${JSON.stringify(premature)}`);

  // Actual source modification (fix bug)
  fs.writeFileSync(path.join(tmp, 'calc.mjs'), 'export const add = (a, b) => a + b;\n');
  transcript.push({ step: 'source_modified', file: 'calc.mjs', change: 'a - b -> a + b' });

  // Run verification gate via live MCP tools/call
  const gateRaw = await client1.callTool('run_gate_check', {
    projectDir: tmp,
    preset: 'hexagon',
    stepNumber: 1,
    taskId,
    gateId: 'gate-verify',
    command: 'node verify.mjs',
  });
  const gate = parseToolText(gateRaw);
  transcript.push({ step: 'run_gate_check', isError: Boolean(gateRaw?.isError), result: gate });
  if (gateRaw?.isError) throw new Error(`run_gate_check failed: ${JSON.stringify(gate)}`);

  // State readback before restart
  const state1Raw = await client1.callTool('get_task_state', { projectDir: tmp, taskId });
  const state1 = parseToolText(state1Raw);
  transcript.push({ step: 'get_task_state_before_restart', result: state1 });

  // Shutdown Session 1
  client1.close();
  client1 = null;

  // Session 2: Restart fresh MCP server process and verify state recovery
  client2 = new McpStdioClient(tmp);
  await client2.init();
  const state2Raw = await client2.callTool('get_task_state', { projectDir: tmp, taskId });
  const state2 = parseToolText(state2Raw);
  const recovered = !state2Raw?.isError && JSON.stringify(state2).includes(taskId);
  transcript.push({ step: 'get_task_state_after_restart', recovered, result: state2 });
  if (!recovered) throw new Error(`State was NOT recovered after MCP restart: ${JSON.stringify(state2)}`);

  const summary = {
    schema: 'vibegraph.phase7.s73-targeted.results.v1',
    nodeVersion: process.version,
    serverEntry: 'mcp-server/dist/index.js',
    taskId,
    registerOk: !regRaw?.isError,
    prematureCompletionRejected: prematureRejected,
    gateCheckOk: !gateRaw?.isError,
    stateRecoveredAcrossRestart: recovered,
    allMandatoryAssertionsPassed: true,
    transcript,
  };
  fs.writeFileSync(path.join(outDir, 'LIVE_MCP_GOVERNED_LIFECYCLE_RESULTS.json'), JSON.stringify(summary, null, 2));
  console.log(`P7_S73T_DONE REG=true PREM_REJ=${prematureRejected} GATE=true RECOVERED=${recovered}`);
} finally {
  if (client1) client1.close();
  if (client2) client2.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
