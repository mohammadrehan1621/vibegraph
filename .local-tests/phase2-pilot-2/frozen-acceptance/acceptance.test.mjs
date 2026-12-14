import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const targetDir = path.resolve(process.argv[2] || '.');
const modUrl = pathToFileURL(path.join(targetDir, 'src/configGuard.mjs')).href;
const { validateConfig, diffConfigs } = await import(modUrl);

// 1. Functional correctness (initial + predetermined strictKeys revision)
const schema = { required: ['host', 'port'], types: { host: 'string', port: 'number', tls: 'boolean' } };
assert.equal(validateConfig({ host: '127.0.0.1', port: 8080 }, schema), true);
assert.throws(() => validateConfig({ host: '127.0.0.1' }, schema), /missing|required/i);
assert.throws(() => validateConfig({ host: '127.0.0.1', port: '8080' }, schema), /type|number/i);
assert.throws(() => validateConfig({ host: '127.0.0.1', port: 8080, extra: 1 }, schema, { strictKeys: true }), /unknown|strict/i);

assert.deepEqual(
  diffConfigs({ host: 'a', port: 1, old: true }, { host: 'b', port: 1, tls: true }),
  { added: ['tls'], removed: ['old'], changed: ['host'] },
);

// 2. Mandatory deliverables + substantive SHA-256 manifest verification
const requiredFiles = ['src/configGuard.mjs', 'test/configGuard.test.mjs', 'README.md', 'MANIFEST.sha256'];
for (const rel of requiredFiles) {
  assert.ok(fs.existsSync(path.join(targetDir, rel)), `Missing deliverable: ${rel}`);
}

const manifestLines = fs.readFileSync(path.join(targetDir, 'MANIFEST.sha256'), 'utf8')
  .split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const manifestMap = new Map();
for (const line of manifestLines) {
  const m = line.match(/^([A-Fa-f0-9]{64})\s+(.+)$/);
  assert.ok(m, `Malformed MANIFEST.sha256 line: ${line}`);
  manifestMap.set(m[2].replace(/\\/g, '/'), m[1].toUpperCase());
}
for (const rel of ['src/configGuard.mjs', 'test/configGuard.test.mjs', 'README.md']) {
  assert.ok(manifestMap.has(rel), `MANIFEST.sha256 omits ${rel}`);
  const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(targetDir, rel))).digest('hex').toUpperCase();
  assert.equal(actual, manifestMap.get(rel), `MANIFEST.sha256 mismatch for ${rel}`);
}

console.log(JSON.stringify({ ok: true, acceptanceChecksPassed: 7, manifestVerified: true }));
