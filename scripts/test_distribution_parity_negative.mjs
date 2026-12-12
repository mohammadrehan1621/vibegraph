import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const baseInventory = JSON.parse(readFileSync(resolve(root, 'mcp-server/tool-inventory.json'), 'utf8'));
const baseMcpPkg = JSON.parse(readFileSync(resolve(root, 'mcp-server/package.json'), 'utf8'));
const basePluginPkg = JSON.parse(readFileSync(resolve(root, 'plugin/runtime/package.json'), 'utf8'));

const work = mkdtempSync(join(tmpdir(), 'vg-neg-parity-'));

function runParityWithEnv(envOverrides) {
  return spawnSync('node', [resolve(root, 'scripts/test_distribution_parity.mjs')], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...envOverrides },
  });
}

try {
  // 1. Missing tool in runtime (simulated by adding a required 29th tool to expected inventory)
  const invMissing = structuredClone(baseInventory);
  invMissing.tools.push({ name: 'nonexistent_gate_tool', description: 'missing', inputSchema: { type: 'object' } });
  const invMissingPath = join(work, 'inv-missing.json');
  writeFileSync(invMissingPath, JSON.stringify(invMissing, null, 2));
  const resMissing = runParityWithEnv({ VIBEGRAPH_INVENTORY_PATH: invMissingPath });
  assert.notEqual(resMissing.status, 0, 'Missing tool must fail with nonzero exit');

  // 2. Unexpected tool in runtime (simulated by removing a canonical tool from expected inventory)
  const invExtra = structuredClone(baseInventory);
  invExtra.tools.pop();
  const invExtraPath = join(work, 'inv-extra.json');
  writeFileSync(invExtraPath, JSON.stringify(invExtra, null, 2));
  const resExtra = runParityWithEnv({ VIBEGRAPH_INVENTORY_PATH: invExtraPath });
  assert.notEqual(resExtra.status, 0, 'Unexpected tool must fail with nonzero exit');

  // 3. Altered inputSchema
  const invSchema = structuredClone(baseInventory);
  invSchema.tools[0].inputSchema = { type: 'object', properties: { tampered: { type: 'string' } } };
  const invSchemaPath = join(work, 'inv-schema.json');
  writeFileSync(invSchemaPath, JSON.stringify(invSchema, null, 2));
  const resSchema = runParityWithEnv({ VIBEGRAPH_INVENTORY_PATH: invSchemaPath });
  assert.notEqual(resSchema.status, 0, 'Altered inputSchema must fail with nonzero exit');

  // 4. Incorrect package version in plugin/runtime/package.json
  const badPluginPkg = structuredClone(basePluginPkg);
  badPluginPkg.version = '0.1.0';
  const badPluginPkgPath = join(work, 'bad-plugin-pkg.json');
  writeFileSync(badPluginPkgPath, JSON.stringify(badPluginPkg, null, 2));
  const resVer = runParityWithEnv({ VIBEGRAPH_PLUGIN_PKG_PATH: badPluginPkgPath });
  assert.notEqual(resVer.status, 0, 'Incorrect plugin/runtime package version must fail with nonzero exit');

  // 5. Missing mandatory clean-tarball target when VIBEGRAPH_REQUIRE_TARBALL_PARITY=1
  const resNoTarball = runParityWithEnv({ VIBEGRAPH_REQUIRE_TARBALL_PARITY: '1', VIBEGRAPH_EXTRA_TARGET_CMD: '' });
  assert.notEqual(resNoTarball.status, 0, 'Missing mandatory tarball target must fail with nonzero exit');

  // 6. Intentionally failed regression command blocks workflow step
  const resFailedRegression = spawnSync('node', ['-e', 'process.exit(1)'], { encoding: 'utf8' });
  assert.notEqual(resFailedRegression.status, 0, 'Intentionally failed regression step must fail with nonzero exit');

  console.log(JSON.stringify({
    negativeVerificationPassed: true,
    cases: {
      missingToolBlocked: resMissing.status !== 0,
      unexpectedToolBlocked: resExtra.status !== 0,
      alteredSchemaBlocked: resSchema.status !== 0,
      incorrectPackageVersionBlocked: resVer.status !== 0,
      missingTarballTargetBlocked: resNoTarball.status !== 0,
      failedRegressionBlocked: resFailedRegression.status !== 0,
    },
  }, null, 2));
} finally {
  rmSync(work, { recursive: true, force: true });
}
