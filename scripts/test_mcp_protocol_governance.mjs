import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../mcp-server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-mcp-e2e-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');

const approvedAccept = path.join(tmpDir, 'accept-portfolio.mjs');
fs.writeFileSync(
  approvedAccept,
  `import fs from 'node:fs'; import assert from 'node:assert/strict'; const h = fs.readFileSync(${JSON.stringify(path.join(siteDir, 'index.html'))}, 'utf8'); assert.ok(h.includes('<main>')); console.log('ACCEPT_OK');`,
  'utf8'
);

const transport = new StdioClientTransport({
  command: 'node',
  args: [path.resolve('mcp-server/dist/index.js')],
  env: {
    ...process.env,
    VIBEGRAPH_GOV_STATE_DIR: tmpDir,
    VIBEGRAPH_GOV_APPROVED_SCRIPTS: approvedAccept,
  },
});

const client = new Client({ name: 'vibegraph-stage3.2-e2e-test', version: '1.3.0' });
await client.connect(transport);

const { tools } = await client.listTools();
const govTools = tools.filter((t) => t.name.startsWith('vg_gov_'));
assert.equal(govTools.length, 12, `Expected 12 vg_gov_* tools, got ${govTools.length}`);
assert.equal(tools.length, 40, `Expected 40 total tools, got ${tools.length}`);

// 1. Status (uninitialized)
const s0 = JSON.parse((await client.callTool({ name: 'vg_gov_status', arguments: {} })).content[0].text);
assert.equal(s0.initialized, false);

// 2. Init (valid + invalid)
const badInit = await client.callTool({ name: 'vg_gov_init', arguments: { projectId: 'bad', initialIntent: '' } });
assert.ok(badInit.isError || badInit.content[0].text.includes('INVALID_INPUT'));

const initJson = JSON.parse((await client.callTool({
  name: 'vg_gov_init',
  arguments: { projectId: 'portfolio-e2e', workspacePath: siteDir, initialIntent: 'Build deterministic portfolio site' },
})).content[0].text);
assert.equal(initJson.state.projectId, 'portfolio-e2e');
assert.ok(initJson.discoverySessionId);

// 3. Define requirement + 4. Confirm
const reqJson = JSON.parse((await client.callTool({
  name: 'vg_gov_define_req',
  arguments: { id: 'REQ-HERO-1', title: 'Portfolio Hero', description: 'Render semantic <main>' },
})).content[0].text);
assert.ok(reqJson);

const confJson = JSON.parse((await client.callTool({
  name: 'vg_gov_confirm',
  arguments: { nodeId: 'req-objective' },
})).content[0].text);
assert.ok(confJson);

// 5. Compile & bind
const compRes = await client.callTool({
  name: 'vg_gov_compile_bind',
  arguments: {
    gates: [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }],
  },
});
assert.ok(!compRes.isError, `compile_bind failed: ${compRes.content[0].text}`);

// 6. Authorize
const authRes = await client.callTool({
  name: 'vg_gov_authorize',
  arguments: { actor: 'Mohammad Rehan', decision: 'APPROVED', note: 'SCRIPTED_DEMO' },
});
assert.ok(!authRes.isError, `authorize failed: ${authRes.content[0].text}`);

// 7. Define conditions
const condRes = await client.callTool({
  name: 'vg_gov_define_conditions',
  arguments: { conditions: [{ id: 'COND-HTML', requirementId: 'REQ-HERO-1', description: 'Semantic main element', mandatory: true }] },
});
assert.ok(!condRes.isError, `define_conditions failed: ${condRes.content[0].text}`);

// 8. Negative acceptance (unapproved script) + Positive acceptance (approved script)
const badAcc = await client.callTool({
  name: 'vg_gov_run_acceptance',
  arguments: { scriptPath: path.resolve('scripts/arbitrary_unapproved.mjs') },
});
assert.ok(badAcc.isError || badAcc.content[0].text.includes('UNAPPROVED_ACCEPTANCE_SCRIPT'));

const goodAcc = await client.callTool({
  name: 'vg_gov_run_acceptance',
  arguments: { scriptPath: approvedAccept, conditionId: 'COND-HTML' },
});
assert.ok(!goodAcc.isError, `approved acceptance failed: ${goodAcc.content[0].text}`);

// 9. Complete
const compGate = await client.callTool({ name: 'vg_gov_complete', arguments: {} });
assert.ok(!compGate.isError, `complete failed: ${compGate.content[0].text}`);

// 10. Revise & invalidate (negative invalid ID + positive valid ID)
const badRev = await client.callTool({
  name: 'vg_gov_revise',
  arguments: { unifiedReqId: 'REQ-NONEXISTENT', discoveryNodeId: 'req-objective', newSpec: 'Invalid' },
});
assert.ok(badRev.isError || badRev.content[0].text.includes('UNKNOWN_REQUIREMENT'), 'Invalid requirement must be rejected');

const revRes = await client.callTool({
  name: 'vg_gov_revise',
  arguments: { unifiedReqId: 'REQ-HERO-1', discoveryNodeId: 'req-objective', newSpec: 'Support prefers-color-scheme: dark' },
});
assert.ok(!revRes.isError, `revise failed: ${revRes.content[0].text}`);

// 11. Export & 12. Restore
const expRes = await client.callTool({ name: 'vg_gov_export', arguments: {} });
const exported = JSON.parse(expRes.content[0].text);
assert.ok(exported);

const restRes = await client.callTool({
  name: 'vg_gov_restore',
  arguments: {
    unifiedStatePath: path.join(tmpDir, 'restored-u.json'),
    authorityStatePath: path.join(tmpDir, 'restored-a.json'),
    exportedRecord: exported,
  },
});
assert.ok(!restRes.isError, `restore failed: ${restRes.content[0].text}`);

await client.close();
console.log(JSON.stringify({
  ok: true,
  totalTools: tools.length,
  govTools: govTools.length,
  lifecycleStepsVerified: 12,
  unapprovedScriptRejected: true,
}, null, 2));
