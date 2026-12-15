import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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

// 1. Default denial when no ALLOW rule matches
assert.equal(evaluatePolicy(rules, { role: 'guest', suspended: false }), false);

// 2. Preservation of default Stage 1 behavior when denyOverridesAllow is omitted or false
assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }), true);
assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }, { denyOverridesAllow: false }), true);

// 3. Correct DENY precedence when explicitly enabled
assert.equal(evaluatePolicy(rules, { role: 'admin', suspended: true }, { denyOverridesAllow: true }), false);

// 4. Deterministic audit aggregation & duplicate ruleId handling
assert.deepEqual(
  summarizeAudit([
    { ruleId: 'r-b', allowed: true },
    { ruleId: 'r-a', allowed: false },
    { ruleId: 'r-b', allowed: true },
  ]),
  { total: 3, allowed: 2, denied: 1, ruleIds: ['r-a', 'r-b'] },
);

// 5. Developer tests execution
execFileSync(process.execPath, [path.join(targetDir, 'test/policyEval.test.mjs')], { encoding: 'utf8', stdio: 'pipe' });

// 6. Manifest verification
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

console.log(JSON.stringify({ ok: true, stage2RegressionV13ChecksPassed: 6, manifestVerified: true }));
