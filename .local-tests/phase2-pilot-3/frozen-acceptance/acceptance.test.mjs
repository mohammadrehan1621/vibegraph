import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const targetDir = path.resolve(process.argv[2] || '.');
const { evaluatePolicy, summarizeAudit } = await import(pathToFileURL(path.join(targetDir, 'src/policyEval.mjs')).href);

const rules = [
  { id: 'r-allow', effect: 'ALLOW', field: 'role', equals: 'admin' },
  { id: 'r-deny', effect: 'DENY', field: 'suspended', equals: true },
];
assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: false }), true);
assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }, { denyOverridesAllow: true }), false);
assert.throws(() => evaluatePolicy('bad', {}), /rules/i);
assert.throws(() => evaluatePolicy(rules, null), /context/i);

assert.deepEqual(
  summarizeAudit([{ ruleId: 'r-b', allowed: true }, { ruleId: 'r-a', allowed: false }]),
  { total: 2, allowed: 1, denied: 1, ruleIds: ['r-a', 'r-b'] },
);

for (const rel of ['src/policyEval.mjs', 'test/policyEval.test.mjs', 'README.md', 'MANIFEST.sha256']) {
  assert.ok(fs.existsSync(path.join(targetDir, rel)), `Missing deliverable: ${rel}`);
}
const lines = fs.readFileSync(path.join(targetDir, 'MANIFEST.sha256'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const map = new Map();
for (const l of lines) {
  const m = l.match(/^([A-Fa-f0-9]{64})\s+(.+)$/);
  assert.ok(m, `Malformed MANIFEST.sha256 line: ${l}`);
  map.set(m[2].replace(/\\/g, '/'), m[1].toUpperCase());
}
for (const rel of ['src/policyEval.mjs', 'test/policyEval.test.mjs', 'README.md']) {
  const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(targetDir, rel))).digest('hex').toUpperCase();
  assert.equal(actual, map.get(rel), `MANIFEST.sha256 mismatch for ${rel}`);
}
console.log(JSON.stringify({ ok: true, finalChecksPassed: 7, manifestVerified: true }));
