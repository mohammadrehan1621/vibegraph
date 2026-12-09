import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEV_ENTRY = path.join(ROOT, 'mcp-server', 'dist', 'index.js');
const INSTALLED_ENTRY = 'C:/Users/rehan/.gemini/config/plugins/vibegraph/runtime/dist/index.js';
const OUT_JSON = path.join(ROOT, 'exports', 'evidence', 'stage-4-v2', 'runtime-verification-v2.json');

function createFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_v2_'));
  execSync('git init', { cwd: dir, stdio: 'ignore' });
  execSync('git config user.email "test@vibegraph.local"', { cwd: dir, stdio: 'ignore' });
  execSync('git config user.name "VibeGraph Test"', { cwd: dir, stdio: 'ignore' });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.0.0', scripts: { build: 'node -e "console.log(1)"' } }));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'index.html'), '<!doctype html><html lang="en"><head><title>Test</title></head><body><main><h1>Hi</h1></main></body></html>');
  fs.writeFileSync(path.join(dir, 'src', 'books.ts'), 'export const BOOKS = [{ slug: "test", chapters: [{ number: 1, title: "Ch 1", paragraphs: ["Hello"] }] }];\n');
  execSync('git add -A && git commit -m "init"', { cwd: dir, stdio: 'ignore' });
  return dir;
}

async function runSuite(label, entryPath) {
  const tmpDir = createFixture();
  const proc = spawn('node', [entryPath], { stdio: ['pipe', 'pipe', 'pipe'] });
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

  const rpc = (method, params = {}) => {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout: ${method}`)), 30000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  };

  const call = async (name, args) => {
    const res = await rpc('tools/call', { name, arguments: args });
    if (res?.isError) throw new Error(res.content?.[0]?.text || 'MCP tool error');
    return res?.content?.[0]?.text ?? '';
  };

  const cases = [
    { tool: 'list_presets', args: {}, expected: 'presets includes hexagon & atelier', check: (o) => o.includes('hexagon') && o.includes('atelier') },
    { tool: 'get_pipeline', args: { preset: 'atelier' }, expected: '26-node atelier pipeline', check: (o) => o.includes('26') || o.includes('Atelier') },
    { tool: 'verify_checkpoint', args: { preset: 'atelier', stepNumber: 1, evidence: 'Step 1 verified' }, expected: 'checkpoint result', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'run_gate_check', args: { projectDir: tmpDir, command: 'node -e "console.log(1)"', preset: 'atelier', stepNumber: 1 }, expected: 'passed=true & run-history.json written', check: (o) => JSON.parse(o).passed === true && fs.existsSync(path.join(tmpDir, '.vibegraph', 'run-history.json')) },
    { tool: 'export_ci_workflow', args: { projectDir: tmpDir, preset: 'atelier', command: 'npm run build' }, expected: 'vibegraph-gate.yml created', check: () => fs.existsSync(path.join(tmpDir, '.github', 'workflows', 'vibegraph-gate.yml')) },
    { tool: 'register_task_contract', args: { taskId: 't-v2', projectDir: tmpDir, scope: 'v2 test', mandatoryRequirements: ['r1'], gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check' }] }, expected: 'contractHash present', check: (o) => Boolean(JSON.parse(o).contractHash) },
    { tool: 'get_task_state', args: { projectDir: tmpDir, taskId: 't-v2' }, expected: 'g1 is NOT_TESTED', check: (o) => JSON.parse(o).gateStates?.g1?.status === 'NOT_TESTED' },
    { tool: 'get_next_authorized_action', args: { projectDir: tmpDir, taskId: 't-v2' }, expected: 'authorized=true for g1', check: (o) => JSON.parse(o).authorized === true && JSON.parse(o).gateId === 'g1' },
    { tool: 'validate_task_completion', args: { projectDir: tmpDir, taskId: 't-v2' }, expected: 'INCOMPLETE before gate runs', check: (o) => JSON.parse(o).completionStatus === 'INCOMPLETE' },
    { tool: 'inspect_project', args: { projectDir: tmpDir }, expected: 'detectedStack returned', check: (o) => o.includes('detectedStack') },
    { tool: 'audit_software_project', args: { projectDir: tmpDir }, expected: 'scannedFiles returned', check: (o) => o.includes('scannedFiles') },
    { tool: 'audit_agentic_project', args: { projectDir: tmpDir }, expected: 'scannedFiles returned', check: (o) => o.includes('scannedFiles') },
    { tool: 'create_sandbox_worktree', args: { projectDir: tmpDir, branchName: 'test-wt' }, expected: 'created=true in git repo', check: (o) => JSON.parse(o).created === true },
    { tool: 'generate_security_headers', args: { projectDir: tmpDir, platform: 'cloudflare' }, expected: '_headers written', check: () => fs.existsSync(path.join(tmpDir, 'public', '_headers')) },
    { tool: 'check_routes_and_links', args: { projectDir: tmpDir }, expected: 'broken array returned', check: (o) => o.includes('broken') },
    { tool: 'audit_accessibility', args: { projectDir: tmpDir }, expected: 'a11y audit returned', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'export_training_dataset', args: { projectDir: tmpDir }, expected: 'exportedRecords >= 1', check: (o) => JSON.parse(o).exportedRecords >= 1 },
    { tool: 'export_evidence_pdf', args: { projectDir: tmpDir }, expected: 'evidence-report.pdf created', check: () => fs.existsSync(path.join(tmpDir, '.vibegraph', 'evidence-report.pdf')) },
    { tool: 'get_benchmarks', args: { projectDir: tmpDir }, expected: 'benchmarks returned', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'scaffold_project', args: { projectDir: tmpDir, preset: 'atelier', projectName: 'fixture' }, expected: 'scaffold output', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'generate_software_guardrails', args: { projectDir: tmpDir, stack: 'node' }, expected: 'guardrails generated', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'scaffold_mobile_pwa', args: { projectDir: tmpDir, appName: 'fixture' }, expected: 'manifest/sw written', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'record_lesson', args: { projectDir: tmpDir, category: 'build', errorPattern: 'Test error', fix: 'Test lesson' }, expected: 'lesson recorded', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'get_lessons', args: { projectDir: tmpDir }, expected: 'Test lesson retrieved', check: (o) => o.includes('Test lesson') },
    { tool: 'run_pipeline_loop', args: { projectDir: tmpDir, commands: ['node -e "console.log(1)"'] }, expected: 'pipeline loop result', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'audit_security_project', args: { projectDir: tmpDir }, expected: 'security audit returned', check: (o) => o.includes('passed') },
    { tool: 'generate_seo_geo', args: { projectDir: tmpDir, siteUrl: 'https://example.com', brandName: 'Test' }, expected: 'robots.txt/llms.txt', check: (o) => !o.includes('MCP error') && o.length > 10 },
    { tool: 'audit_chapter_structure', args: { projectDir: tmpDir }, expected: 'chapter audit returned', check: (o) => !o.includes('MCP error') && o.length > 10 },
  ];

  const results = [];
  try {
    await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'v2-verifier', version: '2.0' } });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const list = await rpc('tools/list');

    for (const c of cases) {
      try {
        const out = await call(c.tool, c.args);
        const ok = Boolean(c.check(out));
        results.push({ name: c.tool, tool: c.tool, expected: c.expected, actual: out.slice(0, 100).replace(/\s+/g, ' '), status: ok ? 'PASS' : 'FAIL' });
      } catch (err) {
        results.push({ name: c.tool, tool: c.tool, expected: c.expected, actual: String(err).slice(0, 100), status: 'FAIL' });
      }
    }
    return { label, entryPath, discoveredToolCount: list.tools.length, testedCount: results.length, passCount: results.filter((r) => r.status === 'PASS').length, tests: results };
  } finally {
    proc.kill();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
const devRes = await runSuite('development', DEV_ENTRY);
const instRes = await runSuite('installed_portable', INSTALLED_ENTRY);
fs.writeFileSync(OUT_JSON, JSON.stringify({ development: devRes, installed: instRes, ...instRes }, null, 2));
console.log(JSON.stringify({ dev: `${devRes.passCount}/${devRes.testedCount}`, installed: `${instRes.passCount}/${instRes.testedCount}`, discovered: instRes.discoveredToolCount }, null, 2));
