import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '../../../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../../../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import {
  evaluateScopedEvidence,
  getGitState,
  registerTaskContract,
  recordExecutionReceipt,
  validateTaskCompletion,
} from '../../../mcp-server/dist/enforcement.js';

function run(cmd, cwd) {
  return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();
}
function write(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}
function sha256File(p) {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

const checks = [];

// MC-01: Defensive — template-literal require() and import.meta.glob() conservatively rejected
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s51-mc-def-'));
  try {
    write(dir, 'a.js', 'const mod = require(`./x/${name}`);\n');
    write(dir, 'b.js', 'const mods = import.meta.glob("./*.js");\n');
    write(dir, 'c.mjs', 'import { x } from "./missing.mjs";\nexport const y = x;\n');
    const ra = evaluateScopedEvidence(dir, { inputs: ['a.js'] });
    const rb = evaluateScopedEvidence(dir, { inputs: ['b.js'] });
    const rc = evaluateScopedEvidence(dir, { inputs: ['c.mjs'] });
    assert.equal(ra.supported, false);
    assert.equal(rb.supported, false);
    assert.equal(rc.supported, false);
    checks.push({
      id: 'MC-01_defensive_unsupported_constructs',
      pass: true,
      templateRequireReason: ra.reason,
      importMetaGlobReason: rb.reason,
      unresolvedImportReason: rc.reason,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// MC-02: Defensive — global tsconfig.json change invalidates scoped receipt
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s51-mc-cfg-'));
  try {
    write(dir, 'package.json', '{"name":"cfg-sim","type":"module"}\n');
    write(dir, 'tsconfig.json', '{"compilerOptions":{"strict":true}}\n');
    write(dir, 'src/mod.mjs', 'export const ok = true;\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);
    const cmd = 'node -e "process.exit(0)"';
    registerTaskContract({
      taskId: 'mc-cfg-task',
      projectDir: dir,
      scope: 'Config invalidation check',
      mandatoryRequirements: ['REQ-CFG'],
      gates: [{ gateId: 'g1', title: 'G1', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd, verificationScope: { inputs: ['src/mod.mjs'] } }],
    });
    recordExecutionReceipt(dir, { taskId: 'mc-cfg-task', gateId: 'g1', command: cmd, status: 'PASS', exitCode: 0, ...getGitState(dir), artifactHashes: {} });
    assert.equal(validateTaskCompletion(dir, 'mc-cfg-task').completionStatus, 'VERIFIED_COMPLETE');
    write(dir, 'tsconfig.json', '{"compilerOptions":{"strict":false}}\n');
    const after = validateTaskCompletion(dir, 'mc-cfg-task');
    assert.equal(after.completionStatus, 'INCOMPLETE');
    assert.equal(after.gateStates.g1.status, 'STALE');
    checks.push({ id: 'MC-02_tsconfig_change_invalidates_scoped', pass: true, afterStatus: after.completionStatus, gateStatus: after.gateStates.g1.status });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// MC-03: End-to-end live MCP lifecycle (register_task_contract -> run_gate_check -> get_task_state -> validate_task_completion)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s51-mc-mcp-'));
  const transport = new StdioClientTransport({ command: 'node', args: [path.resolve('mcp-server/dist/index.js')] });
  const client = new Client({ name: 's51-mc-lifecycle', version: '1.0.0' }, { capabilities: {} });
  try {
    write(dir, 'package.json', '{"name":"mcp-sim","type":"module"}\n');
    write(dir, 'src/index.mjs', 'export const v = 1;\n');
    write(dir, 'docs/README.md', '# Initial\n');
    run('git init', dir);
    run('git config user.email "exp@rehanquantlab.local"', dir);
    run('git config user.name "VG Exp"', dir);
    run('git add .', dir);
    run('git commit -m "init"', dir);

    await client.connect(transport);
    const parse = (r) => JSON.parse(r.content[0].text);

    const reg = parse(await client.callTool({
      name: 'register_task_contract',
      arguments: {
        taskId: 'mc-live-task',
        projectDir: dir,
        scope: 'Live MCP contract lifecycle check',
        mandatoryRequirements: ['REQ-MCP-01'],
        gates: [{ gateId: 'g-live', title: 'Live Gate', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: 'node -e "process.exit(0)"' }],
      },
    }));
    assert.ok(reg.contractHash, 'contractHash must be returned');

    const runRes = parse(await client.callTool({
      name: 'run_gate_check',
      arguments: {
        projectDir: dir,
        preset: 'hexagon',
        stepNumber: 1,
        command: 'node -e "process.exit(0)"',
        taskId: 'mc-live-task',
        gateId: 'g-live',
      },
    }));
    assert.equal(runRes.exitCode, 0);

    const state1 = parse(await client.callTool({ name: 'get_task_state', arguments: { projectDir: dir, taskId: 'mc-live-task' } }));
    assert.equal(state1.gateStates['g-live'].status, 'PASS');
    assert.equal(state1.gateStates['g-live'].scopeMode, 'WHOLE_PROJECT');

    const val1 = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'mc-live-task' } }));
    assert.equal(val1.completionStatus, 'VERIFIED_COMPLETE');

    // Modify file -> whole-project default gate must go STALE
    write(dir, 'docs/README.md', '# Updated\n');
    const val2 = parse(await client.callTool({ name: 'validate_task_completion', arguments: { projectDir: dir, taskId: 'mc-live-task' } }));
    assert.equal(val2.completionStatus, 'INCOMPLETE');
    assert.equal(val2.gateStates['g-live'].status, 'STALE');

    checks.push({
      id: 'MC-03_live_mcp_lifecycle_whole_project_default',
      pass: true,
      initialStatus: val1.completionStatus,
      initialScopeMode: state1.gateStates['g-live'].scopeMode,
      afterEditStatus: val2.completionStatus,
      afterEditGateStatus: val2.gateStates['g-live'].status,
    });
  } finally {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const enfPath = path.resolve('mcp-server/dist/enforcement.js');
const report = {
  suite: 'VG-S51-MC-INTEGRATED',
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  gitHead: run('git rev-parse HEAD', process.cwd()),
  enforcementModulePath: 'mcp-server/dist/enforcement.js',
  enforcementModuleSha256: sha256File(enfPath),
  totalChecks: checks.length,
  passedChecks: checks.filter((c) => c.pass).length,
  checks,
};
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('docs/phase5/stage5.1-milestone-c/MC_INTEGRATED_RESULTS.json', JSON.stringify(report, null, 2), 'utf8');
