import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort();
}

function checkNoLocalTestsRefs(govDir, label) {
  const files = listFiles(govDir, '.mjs');
  const hits = [];
  for (const file of files) {
    const content = fs.readFileSync(path.join(govDir, file), 'utf8');
    if (content.includes('.local-tests')) {
      hits.push(file);
    }
  }
  return { label, fileCount: files.length, localTestsHits: hits, ok: files.length === 19 && hits.length === 0 };
}

function checkRuntimeParity() {
  const mcpDist = path.join(REPO_ROOT, 'mcp-server', 'dist');
  const mcpGov = path.join(REPO_ROOT, 'mcp-server', 'governance');
  const plugDist = path.join(REPO_ROOT, 'plugin', 'runtime', 'dist');
  const plugGov = path.join(REPO_ROOT, 'plugin', 'runtime', 'governance');

  const pairs = [
    ...listFiles(mcpDist, '.js').map((f) => ({ rel: `dist/${f}`, a: path.join(mcpDist, f), b: path.join(plugDist, f) })),
    ...listFiles(mcpGov, '.mjs').map((f) => ({ rel: `governance/${f}`, a: path.join(mcpGov, f), b: path.join(plugGov, f) })),
  ];

  const mismatches = [];
  for (const p of pairs) {
    if (!fs.existsSync(p.b)) {
      mismatches.push({ file: p.rel, reason: 'missing_in_plugin' });
      continue;
    }
    const ha = sha256File(p.a);
    const hb = sha256File(p.b);
    if (ha !== hb) {
      mismatches.push({ file: p.rel, reason: 'sha256_mismatch', mcp: ha, plugin: hb });
    }
  }
  return { checked: pairs.length, mismatches, ok: pairs.length >= 27 && mismatches.length === 0 };
}

class McpClient {
  constructor(entryPath, cwd) {
    this.proc = spawn(process.execPath, [entryPath], {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env },
    });
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = '';
    this.stderr = '';

    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk;
      let idx;
      while ((idx = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve, reject } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        } catch {
          // ignore non-JSON stdout lines
        }
      }
    });

    this.proc.stderr.setEncoding('utf8');
    this.proc.stderr.on('data', (d) => {
      this.stderr += d;
    });
  }

  request(method, params = {}, timeoutMs = 15000) {
    const id = this.nextId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout waiting for ${method} (${timeoutMs}ms)`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.proc.stdin.write(payload);
    });
  }

  notify(method, params = {}) {
    this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  async close() {
    try {
      this.proc.stdin.end();
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      const t = setTimeout(() => {
        try {
          this.proc.kill();
        } catch {
          // ignore
        }
        resolve();
      }, 2000);
      this.proc.once('exit', () => {
        clearTimeout(t);
        resolve();
      });
    });
  }
}

function parseToolText(result) {
  const txt = result?.content?.[0]?.text ?? '';
  try {
    return { raw: txt, json: JSON.parse(txt) };
  } catch {
    return { raw: txt, json: null };
  }
}

async function runIsolatedGovernanceLifecycle(entryPath) {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'vg safeguard test '));
  const exportDir = path.join(tmpBase, 'gov export');
  fs.mkdirSync(exportDir, { recursive: true });
  const unifiedStatePath = path.join(exportDir, 'unified-state.json');
  const authorityStatePath = path.join(exportDir, 'authority-state.json');

  const results = {};
  let client = null;

  try {
    client = new McpClient(entryPath, tmpBase);
    const init = await client.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'vg-safeguard-harness', version: '1.0.0' },
    });
    client.notify('notifications/initialized', {});
    results.serverVersion = init?.serverInfo?.version;

    const list = await client.request('tools/list', {});
    const toolNames = (list?.tools ?? []).map((t) => t.name);
    results.toolCount = toolNames.length;

    const statusBefore = await client.request('tools/call', {
      name: 'vg_gov_status',
      arguments: { workspacePath: tmpBase },
    });
    results.statusBefore = { isError: Boolean(statusBefore.isError), ...parseToolText(statusBefore) };

    const govInit = await client.request('tools/call', {
      name: 'vg_gov_init',
      arguments: {
        projectId: 'safeguard-test',
        initialIntent: 'Verify permanent publish-mcp.yml governance safeguards',
        workspacePath: tmpBase,
      },
    });
    results.govInit = { isError: Boolean(govInit.isError), ...parseToolText(govInit) };
    if (govInit.isError) throw new Error('Mandatory vg_gov_init failed');

    const govExport = await client.request('tools/call', {
      name: 'vg_gov_export',
      arguments: {},
    });
    const exportParsed = parseToolText(govExport);
    const exportedRecord = exportParsed.json?.unifiedState ? exportParsed.json : exportParsed.json?.exportedRecord;
    results.govExport = {
      isError: Boolean(govExport.isError),
      hasExportedRecord: Boolean(exportedRecord),
      topLevelKeys: exportParsed.json ? Object.keys(exportParsed.json) : [],
    };
    if (govExport.isError || !exportedRecord) {
      throw new Error('Mandatory vg_gov_export failed: missing unifiedState/exportedRecord payload');
    }

    // Negative control: corrupted restore must be rejected
    const badRestore = await client.request('tools/call', {
      name: 'vg_gov_restore',
      arguments: {
        exportedRecord: { corrupted: true },
        unifiedStatePath,
        authorityStatePath,
      },
    });
    const badParsed = parseToolText(badRestore);
    results.corruptedRestoreRejected =
      Boolean(badRestore.isError) ||
      badParsed.json?.success === false ||
      badParsed.json?.status === 'REJECTED' ||
      /error|invalid|corrupt|reject|missing/i.test(badParsed.raw);
    results.corruptedRestoreResponse = {
      isError: Boolean(badRestore.isError),
      raw: badParsed.raw.slice(0, 500),
    };

    await client.close();
    client = null;

    // Fresh process restart and valid restore
    client = new McpClient(entryPath, tmpBase);
    await client.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'vg-safeguard-restore', version: '1.0.0' },
    });
    client.notify('notifications/initialized', {});

    const goodRestore = await client.request('tools/call', {
      name: 'vg_gov_restore',
      arguments: {
        exportedRecord,
        unifiedStatePath,
        authorityStatePath,
      },
    });
    results.goodRestore = { isError: Boolean(goodRestore.isError), ...parseToolText(goodRestore) };

    const statusAfter = await client.request('tools/call', {
      name: 'vg_gov_status',
      arguments: { workspacePath: tmpBase },
    });
    const afterParsed = parseToolText(statusAfter);
    results.statusAfter = { isError: Boolean(statusAfter.isError), initialized: afterParsed.json?.initialized };

    results.ok =
      results.toolCount === 59 &&
      !results.govInit.isError &&
      results.govExport.hasExportedRecord &&
      results.corruptedRestoreRejected &&
      !results.goodRestore.isError &&
      results.statusAfter.initialized === true;

    return results;
  } finally {
    if (client) await client.close();
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

async function main() {
  const entryPath = process.env.VIBEGRAPH_ENTRY_PATH
    ? path.resolve(process.env.VIBEGRAPH_ENTRY_PATH)
    : path.join(REPO_ROOT, 'mcp-server', 'dist', 'index.js');

  const noLocalTestsMcp = checkNoLocalTestsRefs(path.join(REPO_ROOT, 'mcp-server', 'governance'), 'mcp-server/governance');
  const noLocalTestsPlugin = checkNoLocalTestsRefs(path.join(REPO_ROOT, 'plugin', 'runtime', 'governance'), 'plugin/runtime/governance');
  const parity = checkRuntimeParity();
  const lifecycle = await runIsolatedGovernanceLifecycle(entryPath);

  const report = {
    checkedAt: new Date().toISOString(),
    entryPath,
    noLocalTestsMcp,
    noLocalTestsPlugin,
    parity,
    lifecycle,
    overallPass: noLocalTestsMcp.ok && noLocalTestsPlugin.ok && parity.ok && lifecycle.ok,
  };

  console.log(JSON.stringify(report, null, 2));
  if (!report.overallPass) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
