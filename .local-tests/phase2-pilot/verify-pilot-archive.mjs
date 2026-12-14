import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const MANDATORY_PILOT_DELIVERABLES = [
  '.local-tests/phase2-pilot/PILOT_SPECIFICATION.md',
  '.local-tests/phase2-pilot/KNOWN_LIMITATIONS.md',
  '.local-tests/phase2-pilot/REPRODUCTION.md',
  '.local-tests/phase2-pilot/pilot-runner.mjs',
  '.local-tests/phase2-pilot/verify-pilot-archive.mjs',
  '.local-tests/phase2-pilot/sandbox-app/README.md',
  '.local-tests/phase2-pilot/sandbox-app/src/ledger.mjs',
  '.local-tests/phase2-pilot/sandbox-app/test/ledger.test.mjs',
  '.local-tests/phase2-pilot/evidence/pilot_observations.json',
  '.local-tests/phase2-pilot/evidence/pilot_execution_log.txt',
  '.local-tests/phase2-pilot/SHA256SUMS.txt',
  '.local-tests/phase2-p2.4/p2_4-contradiction-engine.mjs',
  '.local-tests/phase2-p2.4/p2_4-multiturn-providers.mjs',
  '.local-tests/phase2-p2.4/p2_4-multiturn-engine.mjs',
  '.local-tests/phase2-p2.3/p2_3-local-model-adapter.mjs',
  '.local-tests/phase2-p2.2/p2_2-offline-pipeline.mjs',
  '.local-tests/phase2-p2.1/p2_1-contract-bridge.mjs',
  '.local-tests/intent-compiler-cycle02/cycle02-engine.mjs',
  'mcp-server/tool-inventory.json',
];

function sha256File(absPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex').toUpperCase();
}

const missing = MANDATORY_PILOT_DELIVERABLES.filter((rel) => {
  const abs = path.join(rootDir, rel);
  return !fs.existsSync(abs) || !fs.statSync(abs).isFile();
});
assert.equal(missing.length, 0, `Missing pilot deliverables: ${missing.join(', ')}`);

const sumsAbs = path.join(rootDir, '.local-tests/phase2-pilot/SHA256SUMS.txt');
const rawLines = fs.readFileSync(sumsAbs, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const checksumMap = new Map();
for (const line of rawLines) {
  const m = line.match(/^([A-Fa-f0-9]{64})\s+(.+)$/);
  assert.ok(m, `Malformed SHA256SUMS line: ${line}`);
  checksumMap.set(m[2].replace(/\\/g, '/'), m[1].toUpperCase());
}

const expectedHashed = MANDATORY_PILOT_DELIVERABLES.filter((r) => r !== '.local-tests/phase2-pilot/SHA256SUMS.txt');
const uncovered = expectedHashed.filter((r) => !checksumMap.has(r));
assert.equal(uncovered.length, 0, `Files omitted from SHA256SUMS.txt: ${uncovered.join(', ')}`);

for (const [rel, expectedHash] of checksumMap.entries()) {
  const abs = path.join(rootDir, rel);
  assert.ok(fs.existsSync(abs), `Missing file for checksum: ${rel}`);
  assert.equal(sha256File(abs), expectedHash, `Checksum mismatch: ${rel}`);
}

console.log(JSON.stringify({
  ok: true,
  pilotArchiveCompletenessGate: 'PASS',
  mandatoryDeliverablesCount: MANDATORY_PILOT_DELIVERABLES.length,
  checksumCoveredCount: checksumMap.size,
  mismatches: 0,
}));
