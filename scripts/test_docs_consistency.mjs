/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const mcpPkg = JSON.parse(fs.readFileSync(path.resolve('mcp-server/package.json'), 'utf8'));
const mcpLock = JSON.parse(fs.readFileSync(path.resolve('mcp-server/package-lock.json'), 'utf8'));
const plugRuntimePkg = JSON.parse(fs.readFileSync(path.resolve('plugin/runtime/package.json'), 'utf8'));
const plugRuntimeLock = JSON.parse(fs.readFileSync(path.resolve('plugin/runtime/package-lock.json'), 'utf8'));
const pluginManifest = JSON.parse(fs.readFileSync(path.resolve('plugin/plugin.json'), 'utf8'));
const toolInventory = JSON.parse(fs.readFileSync(path.resolve('mcp-server/tool-inventory.json'), 'utf8'));

const version = mcpPkg.version;
const tarball = path.resolve(process.env.VIBEGRAPH_TARBALL_PATH || `mcp-server/vibegraph-mcp-${version}.tgz`);

// 1. Version parity across manifests & lockfiles
assert.equal(mcpLock.version, version, `mcp-server/package-lock.json version mismatch: ${mcpLock.version}`);
assert.equal(mcpLock.packages?.['']?.version, version, `mcp-server/package-lock.json root pkg mismatch`);
assert.equal(plugRuntimePkg.version, version, `plugin/runtime/package.json version mismatch: ${plugRuntimePkg.version}`);
assert.equal(plugRuntimeLock.version, version, `plugin/runtime/package-lock.json version mismatch: ${plugRuntimeLock.version}`);
assert.equal(plugRuntimeLock.packages?.['']?.version, version, `plugin/runtime/package-lock.json root pkg mismatch`);
assert.equal(toolInventory.packageVersion, version, `mcp-server/tool-inventory.json packageVersion mismatch: ${toolInventory.packageVersion}`);
assert.equal(pluginManifest.version, '1.2.1', `Expected plugin/plugin.json version 1.2.1, got ${pluginManifest.version}`);

// 2. Live registered MCP tool inventory over stdio
const transport = new StdioClientTransport({ command: 'node', args: [path.resolve('mcp-server/dist/index.js')] });
const client = new Client({ name: 'docs-consistency-check', version: '1.0.0' }, { capabilities: {} });
await client.connect(transport);
const serverInfo = client.getServerVersion();
const tools = (await client.listTools()).tools.map((t) => t.name).sort();
await client.close();

assert.equal(serverInfo?.version, version, `McpServer version mismatch: ${serverInfo?.version} !== ${version}`);
const govTools = tools.filter((n) => n.startsWith('vg_gov_'));
const baseTools = tools.filter((n) => !n.startsWith('vg_gov_'));
assert.equal(tools.length, 59, `Expected 59 total tools, got ${tools.length}`);
assert.equal(baseTools.length, 28, `Expected 28 baseline tools, got ${baseTools.length}`);
assert.equal(govTools.length, 31, `Expected 31 vg_gov_* tools, got ${govTools.length}`);

// 3. Extract packaged README.md and package.json directly from the tarball
assert.ok(fs.existsSync(tarball), `Release tarball missing: ${tarball}`);
const packagedReadme = execFileSync('tar', ['-xOzf', tarball, 'package/README.md'], { encoding: 'utf8' });
const packagedPkg = JSON.parse(execFileSync('tar', ['-xOzf', tarball, 'package/package.json'], { encoding: 'utf8' }));
assert.equal(packagedPkg.version, version, `Packaged package.json version mismatch: ${packagedPkg.version}`);

// 4. Verify docs contain every live tool name, target version, and zero stale references
const targets = [
  { label: 'tarball:package/README.md', content: packagedReadme },
  { label: 'mcp-server/README.md', content: fs.readFileSync(path.resolve('mcp-server/README.md'), 'utf8') },
  { label: 'README.md', content: fs.readFileSync(path.resolve('README.md'), 'utf8') },
  { label: 'src/pages/DocsPage.tsx', content: fs.readFileSync(path.resolve('src/pages/DocsPage.tsx'), 'utf8') },
];

const stalePatterns = [
  /vibegraph-mcp@0\.2\.1/,
  /vibegraph-mcp@0\.3\.0/,
  /ADVANCED_GOVERNANCE_DEFERRED/,
  /\b28 MCP tools\b/,
  /wrangler pages deploy/,
  /C:\/Users\/rehan\//,
];

for (const { label, content } of targets) {
  assert.ok(content.includes(`vibegraph-mcp@${version}`), `${label} missing version pin vibegraph-mcp@${version}`);
  assert.ok(content.includes('59'), `${label} missing 59 tool count reference`);
  for (const re of stalePatterns) {
    assert.ok(!re.test(content), `${label} contains stale reference matching ${re}`);
  }
  const missingTools = tools.filter((name) => !content.includes(`\`${name}\``) && !content.includes(`'${name}'`));
  assert.equal(missingTools.length, 0, `${label} missing documented tools: ${missingTools.join(', ')}`);
}

console.log(JSON.stringify({
  ok: true,
  version,
  pluginVersion: pluginManifest.version,
  totalTools: tools.length,
  baselineTools: baseTools.length,
  governanceTools: govTools.length,
  verifiedTargets: targets.map((t) => t.label),
  staleReferencesFound: 0,
}, null, 2));
