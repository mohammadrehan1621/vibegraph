import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const root = resolve(import.meta.dirname, '..');
const inventoryPath = process.env.VIBEGRAPH_INVENTORY_PATH || resolve(root, 'mcp-server/tool-inventory.json');
const mcpPkgPath = process.env.VIBEGRAPH_MCP_PKG_PATH || resolve(root, 'mcp-server/package.json');
const pluginPkgPath = process.env.VIBEGRAPH_PLUGIN_PKG_PATH || resolve(root, 'plugin/runtime/package.json');

const inventory = JSON.parse(readFileSync(inventoryPath, 'utf8'));
const mcpPkg = JSON.parse(readFileSync(mcpPkgPath, 'utf8'));
const pluginPkg = JSON.parse(readFileSync(pluginPkgPath, 'utf8'));

if (mcpPkg.version !== inventory.packageVersion) {
  throw new Error(`Version mismatch: mcp-server/package.json (${mcpPkg.version}) !== tool-inventory.json (${inventory.packageVersion})`);
}
if (pluginPkg.version !== inventory.packageVersion) {
  throw new Error(`Version mismatch: plugin/runtime/package.json (${pluginPkg.version}) !== tool-inventory.json (${inventory.packageVersion})`);
}
if (JSON.stringify(pluginPkg.dependencies || {}) !== JSON.stringify(mcpPkg.dependencies || {})) {
  throw new Error('Dependency mismatch between plugin/runtime/package.json and mcp-server/package.json');
}

const expectedTools = new Map(inventory.tools.map((t) => [t.name, t]));
const allowedExceptions = new Set(inventory.exceptions || []);

function canonicalize(obj) {
  if (Array.isArray(obj)) return obj.map(canonicalize);
  if (obj && typeof obj === 'object') {
    return Object.keys(obj)
      .sort()
      .reduce((acc, k) => {
        acc[k] = canonicalize(obj[k]);
        return acc;
      }, {});
  }
  return obj;
}

async function verifyTarget(label, command, args, cwd) {
  const transport = new StdioClientTransport({ command, args, cwd });
  const client = new Client({ name: 'distribution-parity-test', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);

  try {
    const { tools } = await client.listTools();
    const seen = new Set();
    const duplicates = [];
    const unexpected = [];
    const schemaMismatches = [];
    const descriptionMismatches = [];

    for (const tool of tools) {
      if (seen.has(tool.name)) {
        duplicates.push(tool.name);
        continue;
      }
      seen.add(tool.name);

      const expected = expectedTools.get(tool.name);
      if (!expected) {
        if (!allowedExceptions.has(tool.name)) {
          unexpected.push(tool.name);
        }
        continue;
      }

      if ((tool.description || '') !== (expected.description || '')) {
        descriptionMismatches.push(tool.name);
      }

      const actualSchema = JSON.stringify(canonicalize(tool.inputSchema || {}));
      const expectedSchema = JSON.stringify(canonicalize(expected.inputSchema || {}));
      if (actualSchema !== expectedSchema) {
        schemaMismatches.push(tool.name);
      }
    }

    const missing = [];
    for (const name of expectedTools.keys()) {
      if (!seen.has(name) && !allowedExceptions.has(name)) {
        missing.push(name);
      }
    }

    const presetsRes = await client.callTool({ name: 'list_presets', arguments: {} });
    const presetsText = presetsRes.content?.[0]?.text || '';
    const presetsParsed = JSON.parse(presetsText);
    if (!Array.isArray(presetsParsed.presets) || presetsParsed.presets.length === 0) {
      throw new Error(`${label}: list_presets returned empty presets`);
    }

    const pipelineRes = await client.callTool({ name: 'get_pipeline', arguments: { preset: 'hexagon' } });
    const pipelineText = pipelineRes.content?.[0]?.text || '';
    if (!pipelineText.includes('Hexagon Pipeline (16 Nodes)')) {
      throw new Error(`${label}: get_pipeline(hexagon) did not return Hexagon Pipeline (16 Nodes)`);
    }

    const ok =
      duplicates.length === 0 &&
      unexpected.length === 0 &&
      missing.length === 0 &&
      schemaMismatches.length === 0 &&
      descriptionMismatches.length === 0;
    return {
      label,
      ok,
      packageVersion: mcpPkg.version,
      toolCount: tools.length,
      expectedCount: inventory.toolCount,
      duplicates,
      unexpected,
      missing,
      schemaMismatches,
      descriptionMismatches,
      representativeCheck: { presetsCount: presetsParsed.presets.length, hexagonVerified: true },
    };
  } finally {
    await client.close();
  }
}

const targets = [
  { label: 'npm-runtime', command: 'node', args: ['mcp-server/dist/index.js'], cwd: root },
  { label: 'portable-plugin', command: 'node', args: ['plugin/runtime/dist/index.js'], cwd: root },
];

if (process.env.VIBEGRAPH_EXTRA_TARGET_CMD) {
  const extraCwd = process.env.VIBEGRAPH_EXTRA_TARGET_CWD || root;
  const installedPkgPath = resolve(extraCwd, 'node_modules/vibegraph-mcp/package.json');
  try {
    const installedPkg = JSON.parse(readFileSync(installedPkgPath, 'utf8'));
    if (installedPkg.version !== inventory.packageVersion) {
      throw new Error(`Installed tarball version (${installedPkg.version}) !== expected (${inventory.packageVersion})`);
    }
  } catch (err) {
    if (process.env.VIBEGRAPH_REQUIRE_TARBALL_PARITY === '1') throw err;
  }
  targets.push({
    label: process.env.VIBEGRAPH_EXTRA_TARGET_LABEL || 'extra-target',
    command: process.env.VIBEGRAPH_EXTRA_TARGET_CMD,
    args: JSON.parse(process.env.VIBEGRAPH_EXTRA_TARGET_ARGS || '[]'),
    cwd: extraCwd,
  });
} else if (process.env.VIBEGRAPH_REQUIRE_TARBALL_PARITY === '1') {
  throw new Error('VIBEGRAPH_REQUIRE_TARBALL_PARITY=1 requires VIBEGRAPH_EXTRA_TARGET_CMD');
}

const results = [];
let allOk = true;
for (const target of targets) {
  const res = await verifyTarget(target.label, target.command, target.args, target.cwd);
  results.push(res);
  if (!res.ok) allOk = false;
}

console.log(JSON.stringify({ allOk, results }, null, 2));
if (!allOk) {
  process.exit(1);
}
