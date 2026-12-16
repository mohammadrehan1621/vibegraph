/*
 * Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const GOV_TOOLS_14 = [
  'vg_gov_status', 'vg_gov_init', 'vg_gov_define_req', 'vg_gov_confirm',
  'vg_gov_compile_bind', 'vg_gov_authorize', 'vg_gov_define_conditions',
  'vg_gov_run_acceptance', 'vg_gov_revise', 'vg_gov_complete',
  'vg_gov_export', 'vg_gov_restore', 'vg_gov_evidence_status', 'vg_gov_package_evidence',
];

async function inspectDist(label, entryPath) {
  const transport = new StdioClientTransport({ command: 'node', args: [path.resolve(entryPath)] });
  const client = new Client({ name: `parity-42-${label}`, version: '1.0.0' });
  await client.connect(transport);
  const { tools } = await client.listTools();
  const evStatus = await client.callTool({ name: 'vg_gov_evidence_status', arguments: {} });
  await client.close();
  const names = tools.map((t) => t.name);
  const uniqueNames = new Set(names);
  assert.equal(uniqueNames.size, names.length, `${label}: duplicate tool names detected`);
  const missingGov = GOV_TOOLS_14.filter((g) => !uniqueNames.has(g));
  assert.equal(missingGov.length, 0, `${label}: missing gov tools: ${missingGov.join(', ')}`);
  assert.equal(tools.length, 42, `${label}: expected 42 tools, got ${tools.length}`);
  assert.ok(!evStatus.isError, `${label}: vg_gov_evidence_status failed`);
  return { label, tools };
}

const npmDist = await inspectDist('npm-runtime', 'mcp-server/dist/index.js');
const pluginDist = await inspectDist('portable-plugin', 'plugin/runtime/dist/index.js');

const pluginMap = new Map(pluginDist.tools.map((t) => [t.name, t]));
const schemaMismatches = [];
const descriptionMismatches = [];
for (const t of npmDist.tools) {
  const pt = pluginMap.get(t.name);
  assert.ok(pt, `Missing in portable-plugin: ${t.name}`);
  if (JSON.stringify(t.inputSchema) !== JSON.stringify(pt.inputSchema)) schemaMismatches.push(t.name);
  if (t.description !== pt.description) descriptionMismatches.push(t.name);
}
assert.equal(schemaMismatches.length, 0, `Schema mismatches: ${schemaMismatches.join(', ')}`);
assert.equal(descriptionMismatches.length, 0, `Description mismatches: ${descriptionMismatches.join(', ')}`);

console.log(JSON.stringify({
  allOk: true,
  totalTools: npmDist.tools.length,
  baselineTools: npmDist.tools.length - GOV_TOOLS_14.length,
  governanceTools: GOV_TOOLS_14.length,
  schemaMismatches,
  descriptionMismatches,
}, null, 2));
