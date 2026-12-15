import assert from 'node:assert/strict';
import path from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const tmpStateDir = path.resolve('.local-tests/phase3.2-mcp-protocol-test');
const transport = new StdioClientTransport({
  command: 'node',
  args: [path.resolve('mcp-server/dist/index.js')],
  env: {
    ...process.env,
    VIBEGRAPH_GOV_STATE_DIR: tmpStateDir,
    VIBEGRAPH_GOV_APPROVED_SCRIPTS: path.resolve('src/governance/test-stage3.2.mjs'),
  },
});

const client = new Client({ name: 'vibegraph-stage3.2-protocol-test', version: '1.1.0' });
await client.connect(transport);

const { tools } = await client.listTools();
const govTools = tools.filter((t) => t.name.startsWith('vg_gov_'));
assert.equal(govTools.length, 12, `Expected 12 vg_gov_* tools, got ${govTools.length}`);
assert.ok(tools.length >= 40, `Expected >= 40 total tools (28 baseline + 12 governance), got ${tools.length}`);

const statusRes = await client.callTool({ name: 'vg_gov_status', arguments: {} });
const statusJson = JSON.parse(statusRes.content[0].text);
assert.equal(statusJson.initialized, false);

const initRes = await client.callTool({
  name: 'vg_gov_init',
  arguments: { projectId: 'portfolio-mcp-proto', workspacePath: tmpStateDir, initialIntent: 'Build deterministic portfolio site' },
});
const initJson = JSON.parse(initRes.content[0].text);
assert.equal(initJson.state?.projectId, 'portfolio-mcp-proto');
assert.ok(initJson.discoverySessionId);

// Negative test: malformed empty initialIntent must be rejected
const badInit = await client.callTool({
  name: 'vg_gov_init',
  arguments: { projectId: 'bad-proj', initialIntent: '' },
});
assert.ok(badInit.isError || badInit.content[0].text.includes('INVALID_INPUT'), 'Empty initialIntent must be rejected');

const reqRes = await client.callTool({
  name: 'vg_gov_define_req',
  arguments: { id: 'REQ-PORTFOLIO-1', title: 'Portfolio Hero', description: 'Render hero section' },
});
assert.ok(reqRes.content[0].text.length > 0);

const confirmRes = await client.callTool({
  name: 'vg_gov_confirm',
  arguments: { nodeId: 'req-objective' },
});
assert.ok(confirmRes.content[0].text.length > 0);

// Negative test: unapproved script must be rejected
const badAcc = await client.callTool({
  name: 'vg_gov_run_acceptance',
  arguments: { scriptPath: path.resolve('scripts/arbitrary_unapproved.mjs') },
});
assert.ok(badAcc.isError || badAcc.content[0].text.includes('UNAPPROVED_ACCEPTANCE_SCRIPT'), 'Unapproved script must be rejected');

await client.close();
console.log(JSON.stringify({
  ok: true,
  totalTools: tools.length,
  govTools: govTools.length,
  protocolVerified: true,
  unapprovedScriptRejected: true,
}, null, 2));
