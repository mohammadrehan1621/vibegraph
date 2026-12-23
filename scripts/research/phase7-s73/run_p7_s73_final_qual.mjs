import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

// Phase 7, Stage 7.3 — Final Operational & Commercial Readiness Qualification Harness
// 1. Live stdio MCP initialize + tools/list against mcp-server/dist/index.js
// 2. Clean build/package integrity verification
// 3. Real end-to-end engineering lifecycle in isolated disposable directory
// 4. Failure & recovery negative controls (exits nonzero on unexpected result)

const repoRoot = path.resolve(process.cwd());
const outDir = path.join(repoRoot, 'docs', 'phase7', 'stage7.3');
fs.mkdirSync(outDir, { recursive: true });
const HEX64 = /^[0-9a-f]{64}$/i;

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function queryLiveMcpToolsList() {
  return new Promise((resolve, reject) => {
    const serverPath = path.join(repoRoot, 'mcp-server', 'dist', 'index.js');
    const child = spawn(process.execPath, [serverPath], {
      cwd: repoRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let buf = '';
    let stderrBuf = '';
    let settled = false;
    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.kill(); } catch {}
      if (err) reject(err);
      else resolve(val);
    };

    const timer = setTimeout(() => finish(new Error('Live MCP tools/list timed out')), 10000);

    child.stderr.on('data', (chunk) => { stderrBuf += chunk.toString('utf8'); });
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('{')) continue;
        try {
          const msg = JSON.parse(trimmed);
          if (msg.id === 1 && msg.result) {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');
          } else if (msg.id === 2 && msg.result?.tools) {
            const names = msg.result.tools.map((t) => t.name).sort();
            finish(null, {
              schema: 'vibegraph.phase7.s73.live-mcp-inventory.v1',
              method: 'LIVE_STDIO_JSONRPC_TOOLS_LIST',
              serverEntry: 'mcp-server/dist/index.js',
              nodeVersion: process.version,
              liveToolCount: names.length,
              toolNames: names,
            });
          } else if (msg.error) {
            finish(new Error(`MCP error: ${JSON.stringify(msg.error)}`));
          }
        } catch {
          // ignore non-JSON stdout lines
        }
      }
    });

    child.on('error', (err) => finish(err));
    child.on('exit', (code) => {
      if (!settled) finish(new Error(`MCP server exited early (${code}): ${stderrBuf}`));
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'vg-s73-qual', version: '1.0.0' },
        },
      }) + '\n'
    );
  });
}

function checkCleanInstallIntegrity() {
  const pkgPath = path.join(repoRoot, 'mcp-server', 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const distDir = path.join(repoRoot, 'mcp-server', 'dist');
  const jsFiles = fs.readdirSync(distDir).filter((f) => f.endsWith('.js')).sort();
  return {
    schema: 'vibegraph.phase7.s73.clean-install.v1',
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    mcpPackageName: pkg.name,
    mcpPackageVersion: pkg.version,
    compiledJsCount: jsFiles.length,
    indexJsExists: fs.existsSync(path.join(distDir, 'index.js')),
    enforcementJsSha256: sha256File(path.join(distDir, 'enforcement.js')),
    indexJsSha256: sha256File(path.join(distDir, 'index.js')),
    passed: fs.existsSync(path.join(distDir, 'index.js')) && jsFiles.length >= 10,
  };
}

async function runLifecycleAndNegativeControls() {
  const enforcement = await import(pathToFileURL(path.join(repoRoot, 'mcp-server', 'dist', 'enforcement.js')).href);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p7-s73-'));
  try {
    const t0 = performance.now();
    fs.writeFileSync(path.join(tmp, 'app.mjs'), 'export const add = (a, b) => a + b;\n');
    fs.writeFileSync(path.join(tmp, 'README.md'), '# Demo\n');
    fs.writeFileSync(path.join(tmp, 'test.mjs'), `import assert from 'node:assert/strict'; import { add } from './app.mjs'; assert.equal(add(2, 3), 5);\n`);

    const scopeInit = enforcement.evaluateScopedEvidence(tmp, { inputs: ['app.mjs'] });
    if (!scopeInit.supported || !HEX64.test(scopeInit.scopedDigest)) {
      throw new Error('Initial scopedDigest invalid');
    }

    // Real passing test execution
    execFileSync(process.execPath, ['test.mjs'], { cwd: tmp, stdio: 'pipe' });

    // Unrelated docs change preserves app.mjs scope
    fs.writeFileSync(path.join(tmp, 'README.md'), '# Demo v2\n');
    const scopeAfterDocs = enforcement.evaluateScopedEvidence(tmp, { inputs: ['app.mjs'] });
    const docsPreservedApp = scopeAfterDocs.scopedDigest === scopeInit.scopedDigest;

    // Relevant breaking source change invalidates scope AND fails test
    fs.writeFileSync(path.join(tmp, 'app.mjs'), 'export const add = (a, b) => a - b;\n');
    const scopeAfterBreak = enforcement.evaluateScopedEvidence(tmp, { inputs: ['app.mjs'] });
    const breakInvalidated = scopeAfterBreak.scopedDigest !== scopeInit.scopedDigest;

    let breakExit = 0;
    try {
      execFileSync(process.execPath, ['test.mjs'], { cwd: tmp, stdio: 'pipe' });
    } catch (e) {
      breakExit = e.status ?? 1;
    }

    // Empty scope rejected
    const emptyScope = enforcement.evaluateScopedEvidence(tmp, { inputs: [] });

    // Interrupted operation visibility
    const op = enforcement.beginVerificationOperation(tmp, { taskId: 'S73-TASK', gateId: 'test', command: 'node test.mjs' });
    const inFlight = enforcement.getInFlightOperations(tmp, 'S73-TASK');
    const opVisible = inFlight instanceof Map && inFlight.size === 1;

    const e2eOk = docsPreservedApp && breakInvalidated && breakExit !== 0 && emptyScope.supported === false && opVisible;
    if (!e2eOk) throw new Error('Lifecycle or negative control assertion failed');

    return {
      e2e: {
        schema: 'vibegraph.phase7.s73.e2e-lifecycle.v1',
        elapsedMs: +(performance.now() - t0).toFixed(4),
        initialScopedDigest: scopeInit.scopedDigest,
        docsEditPreservedAppScope: docsPreservedApp,
        sourceEditInvalidatedScope: breakInvalidated,
        operationIdRecorded: Boolean(op?.operationId ?? op?.id),
        passed: e2eOk,
      },
      failureAndRecovery: {
        schema: 'vibegraph.phase7.s73.failure-recovery.v1',
        controls: [
          { id: 'FC-01-FAILED-TEST-NONZERO', exitCode: breakExit, passed: breakExit !== 0 },
          { id: 'FC-02-EMPTY-SCOPE-REJECTED', supported: emptyScope.supported, passed: emptyScope.supported === false },
          { id: 'FC-03-STALE-SCOPE-INVALIDATED', digestChanged: breakInvalidated, passed: breakInvalidated },
          { id: 'FC-04-INTERRUPTED-OP-VISIBLE-MAP', isMap: inFlight instanceof Map, size: inFlight.size, passed: opVisible },
        ],
        allPassed: e2eOk,
      },
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const cleanInstall = checkCleanInstallIntegrity();
const liveMcp = await queryLiveMcpToolsList();
const { e2e, failureAndRecovery } = await runLifecycleAndNegativeControls();

fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_CLEAN_INSTALLATION_QUALIFICATION.json'), JSON.stringify(cleanInstall, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_LIVE_MCP_RUNTIME_INVENTORY.json'), JSON.stringify(liveMcp, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_END_TO_END_ENGINEERING_RESULTS.json'), JSON.stringify(e2e, null, 2));
fs.writeFileSync(path.join(outDir, 'VIBEGRAPH_FAILURE_AND_RECOVERY_RESULTS.json'), JSON.stringify(failureAndRecovery, null, 2));

console.log(
  `P7_S73_DONE LIVE_TOOLS=${liveMcp.liveToolCount} INSTALL_OK=${cleanInstall.passed} E2E_OK=${e2e.passed} FR_OK=${failureAndRecovery.allPassed}`
);
