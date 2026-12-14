import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const MANDATORY_PILOT_II_DELIVERABLES = [
  '.local-tests/phase2-pilot-2/PILOT_II_PROTOCOL.md',
  '.local-tests/phase2-pilot-2/OPERATOR_TRIAL_INSTRUCTIONS.md',
  '.local-tests/phase2-pilot-2/starter-template/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/trials/arm-a/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/trials/arm-b/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/trials/arm-c/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/frozen-acceptance/acceptance.test.mjs',
  '.local-tests/phase2-pilot-2/evaluate-pilot-ii.mjs',
  '.local-tests/phase2-pilot-2/verify-pilot-ii-archive.mjs',
  '.local-tests/phase2-pilot-2/evidence/pilot_ii_baseline_evaluation.json',
  '.local-tests/phase2-pilot-2/SHA256SUMS.txt',
];

const missing = MANDATORY_PILOT_II_DELIVERABLES.filter((r) => !fs.existsSync(path.join(rootDir, r)));
assert.equal(missing.length, 0, `Missing Pilot II deliverables: ${missing.join(', ')}`);

const sumsAbs = path.join(rootDir, '.local-tests/phase2-pilot-2/SHA256SUMS.txt');
const lines = fs.readFileSync(sumsAbs, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const map = new Map();
for (const l of lines) {
  const m = l.match(/^([A-Fa-f0-9]{64})\s+(.+)$/);
  assert.ok(m, `Malformed SHA256SUMS line: ${l}`);
  map.set(m[2].replace(/\\/g, '/'), m[1].toUpperCase());
}

for (const rel of MANDATORY_PILOT_II_DELIVERABLES.filter((r) => r !== '.local-tests/phase2-pilot-2/SHA256SUMS.txt')) {
  assert.ok(map.has(rel), `Omitted from SHA256SUMS.txt: ${rel}`);
  const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(rootDir, rel))).digest('hex').toUpperCase();
  assert.equal(actual, map.get(rel), `Checksum mismatch: ${rel}`);
}

console.log(JSON.stringify({ ok: true, pilotIIArchiveGate: 'PASS', mandatoryCount: MANDATORY_PILOT_II_DELIVERABLES.length, checksumCount: map.size, mismatches: 0 }));
