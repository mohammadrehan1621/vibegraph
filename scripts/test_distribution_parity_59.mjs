/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const mcpPkg = JSON.parse(fs.readFileSync(path.resolve('mcp-server/package.json'), 'utf8'));
const expectedVersion = mcpPkg.version;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-parity-59-'));
const tarball = path.resolve(process.env.VIBEGRAPH_TARBALL_PATH || `mcp-server/vibegraph-mcp-${expectedVersion}.tgz`);
const pluginEntry = path.resolve('plugin/runtime/dist/index.js');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

try {
  execFileSync(npmBin, ['init', '-y'], { cwd: tmp, stdio: 'pipe', shell: process.platform === 'win32' });
  execFileSync(npmBin, ['install', tarball, '--omit=dev', '--no-audit', '--no-fund'], {
    cwd: tmp,
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });

  // Invoke installed package bin directly via node to avoid DEP0190 shell warning
  const pkgEntry = path.join(tmp, 'node_modules', 'vibegraph-mcp', 'dist', 'index.js');
  assert.ok(fs.existsSync(pkgEntry), `Installed tarball entry missing: ${pkgEntry}`);

  const npmTransport = new StdioClientTransport({ command: 'node', args: [pkgEntry], cwd: tmp });
  const npmClient = new Client({ name: 'parity-59-npm', version: '1.0.0' }, { capabilities: {} });
  await npmClient.connect(npmTransport);
  const npmInfo = npmClient.getServerVersion();
  const npmTools = (await npmClient.listTools()).tools.map((t) => t.name).sort();
  await npmClient.close();

  const plugTransport = new StdioClientTransport({ command: 'node', args: [pluginEntry], cwd: tmp });
  const plugClient = new Client({ name: 'parity-59-plugin', version: '1.0.0' }, { capabilities: {} });
  await plugClient.connect(plugTransport);
  const plugInfo = plugClient.getServerVersion();
  const plugTools = (await plugClient.listTools()).tools.map((t) => t.name).sort();
  await plugClient.close();

  assert.equal(npmInfo?.version, expectedVersion, `Expected npm server version ${expectedVersion}, got ${npmInfo?.version}`);
  assert.equal(plugInfo?.version, expectedVersion, `Expected plugin server version ${expectedVersion}, got ${plugInfo?.version}`);
  assert.equal(npmTools.length, 59, `Expected 59 npm tools, got ${npmTools.length}`);
  assert.equal(plugTools.length, 59, `Expected 59 plugin tools, got ${plugTools.length}`);
  assert.deepEqual(npmTools, plugTools);

  const govTools = npmTools.filter((n) => n.startsWith('vg_gov_'));
  assert.equal(govTools.length, 31, `Expected 31 vg_gov_* tools, got ${govTools.length}`);

  console.log(JSON.stringify({
    ok: true,
    npmVersion: npmInfo.version,
    pluginVersion: plugInfo.version,
    totalTools: npmTools.length,
    baselineTools: npmTools.length - govTools.length,
    governanceTools: govTools.length,
    exactParity: true,
  }, null, 2));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
