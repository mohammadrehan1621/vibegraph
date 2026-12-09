import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SERVER_ENTRY = path.join(ROOT, 'mcp-server', 'dist', 'index.js');
const OUT_JSON = path.join(ROOT, 'docs', 'architecture', 'phase-zero', 'evidence', 'runtime-verification.json');
const EXEC_PDF = path.join(ROOT, 'exports', 'evidence', 'phase-zero', 'VibeGraph_Phase_Zero_Execution_Evidence.pdf');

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
  return res?.content?.[0]?.text ?? '';
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_all_'));
fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'tmp-test', version: '1.0.0', scripts: { build: 'node -e "console.log(1)"' } }));
fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
fs.writeFileSync(path.join(tmpDir, 'src', 'index.html'), '<!doctype html><html lang="en"><head><title>Test</title></head><body><main><h1>Hi</h1></main></body></html>');

const TOOL_ARGS = {
  list_presets: {},
  get_pipeline: { preset: 'atelier' },
  verify_checkpoint: { preset: 'atelier', stepNumber: 1, completedItems: ['init'] },
  run_gate_check: { projectDir: tmpDir, command: 'node -e "console.log(1)"', preset: 'atelier', stepNumber: 1 },
  export_ci_workflow: { projectDir: tmpDir, preset: 'atelier', command: 'npm run build' },
  export_evidence_pdf: { projectDir: ROOT, outputFile: EXEC_PDF },
  register_task_contract: {
    taskId: 'rt-all-1',
    projectDir: tmpDir,
    scope: 'Runtime test',
    mandatoryRequirements: ['req-1'],
    gates: [{ gateId: 'g-1', title: 'Gate 1', mandatory: true, dependsOn: [], tool: 'run_gate_check' }],
  },
  get_task_state: { projectDir: tmpDir, taskId: 'rt-all-1' },
  get_next_authorized_action: { projectDir: tmpDir, taskId: 'rt-all-1' },
  validate_task_completion: { projectDir: tmpDir, taskId: 'rt-all-1' },
  get_benchmarks: {},
  inspect_project: { projectDir: tmpDir },
  scaffold_project: { projectDir: tmpDir, preset: 'atelier', projectName: 'tmp-test' },
  audit_software_project: { projectDir: tmpDir },
  generate_software_guardrails: { projectDir: tmpDir },
  audit_agentic_project: { projectDir: tmpDir },
  scaffold_mobile_pwa: { projectDir: tmpDir, appName: 'tmp-test' },
  record_lesson: { projectDir: tmpDir, category: 'build', lesson: 'Test lesson', fix: 'Test fix' },
  get_lessons: { projectDir: tmpDir },
  create_sandbox_worktree: { projectDir: tmpDir, branchName: 'test-branch' },
  run_pipeline_loop: { projectDir: tmpDir, preset: 'atelier', maxSteps: 1 },
  audit_security_project: { projectDir: tmpDir },
  generate_seo_geo: { projectDir: tmpDir, siteName: 'Test', siteUrl: 'https://example.com' },
  generate_security_headers: { projectDir: tmpDir, platform: 'cloudflare' },
  check_routes_and_links: { projectDir: tmpDir },
  export_training_dataset: { projectDir: tmpDir },
  audit_accessibility: { projectDir: tmpDir },
  audit_chapter_structure: { projectDir: tmpDir },
};

const tests = [];
try {
  await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'vibegraph-all-tools-verifier', version: '1.0.0' },
  });
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const toolsRes = await rpc('tools/list');
  const discoveredTools = toolsRes.tools.map((t) => ({ name: t.name, description: t.description }));

  for (const t of discoveredTools) {
    const args = TOOL_ARGS[t.name] ?? { projectDir: tmpDir };
    try {
      const out = await callTool(t.name, args);
      tests.push({
        name: `Tool: ${t.name}`,
        tool: t.name,
        expected: 'non-empty response',
        actual: out.slice(0, 90).replace(/\s+/g, ' '),
        status: out.length > 0 ? 'PASS' : 'FAIL',
      });
    } catch (err) {
      tests.push({
        name: `Tool: ${t.name}`,
        tool: t.name,
        expected: 'no RPC error',
        actual: String(err).slice(0, 90),
        status: 'FAIL',
      });
    }
  }

  fs.writeFileSync(
    OUT_JSON,
    JSON.stringify({ serverEntry: SERVER_ENTRY, discoveredToolCount: discoveredTools.length, discoveredTools, tests }, null, 2)
  );
  const passCount = tests.filter((x) => x.status === 'PASS').length;
  console.log(`Tested all ${discoveredTools.length} tools: ${passCount}/${tests.length} PASS.`);
} finally {
  proc.kill();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
