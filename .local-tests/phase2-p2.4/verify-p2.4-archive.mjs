import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const MANDATORY_DELIVERABLES = [
  // P2.4 Core Source
  '.local-tests/phase2-p2.4/p2_4-contradiction-engine.mjs',
  '.local-tests/phase2-p2.4/p2_4-multiturn-providers.mjs',
  '.local-tests/phase2-p2.4/p2_4-multiturn-engine.mjs',
  // P2.4 Executable Tests & Verifier
  '.local-tests/phase2-p2.4/test-p2.4-contradiction-engine.mjs',
  '.local-tests/phase2-p2.4/test-p2.4-providers-and-colab.mjs',
  '.local-tests/phase2-p2.4/test-p2.4-scenarios-a-j.mjs',
  '.local-tests/phase2-p2.4/test-p2.4-integrity-closure.mjs',
  '.local-tests/phase2-p2.4/verify-p2.4-archive.mjs',
  // P2.4 Fixtures, Evidence & Documentation
  '.local-tests/phase2-p2.4/fixtures/colab-multiturn-fixture.json',
  '.local-tests/phase2-p2.4/fixtures/colab-multiturn-bad-fixture.json',
  '.local-tests/phase2-p2.4/evidence/p2_4_scenarios_a_j_traces.json',
  '.local-tests/phase2-p2.4/evidence/historical_regression_log.txt',
  '.local-tests/phase2-p2.4/evidence/p2_4_execution_log.txt',
  '.local-tests/phase2-p2.4/SOURCE_STATE.json',
  '.local-tests/phase2-p2.4/KNOWN_LIMITATIONS.md',
  '.local-tests/phase2-p2.4/REPRODUCTION.md',
  '.local-tests/phase2-p2.4/REQUIREMENT_TO_DELIVERABLE_MATRIX.md',
  '.local-tests/phase2-p2.4/SHA256SUMS.txt',
  // Historical Dependencies & Tests: Cycle 02 (15 files)
  '.local-tests/intent-compiler-cycle02/cycle02-engine.mjs',
  '.local-tests/intent-compiler-cycle02/m3-experimental-runtime.mjs',
  '.local-tests/intent-compiler-cycle02/m3-interface-spec.mjs',
  '.local-tests/intent-compiler-cycle02/m3-worker-runner.mjs',
  '.local-tests/intent-compiler-cycle02/m3_1-session-replay.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-adversarial.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-consolidation.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m1-m2.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3-compat.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3-runtime.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3.1-hardening.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3.1.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3.2.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3.3.mjs',
  '.local-tests/intent-compiler-cycle02/test-cycle02-m3.4.mjs',
  // Historical Dependencies & Tests: P2.1 (6 files)
  '.local-tests/phase2-p2.1/cycle02-engine.mjs',
  '.local-tests/phase2-p2.1/p2_1-contract-bridge.mjs',
  '.local-tests/phase2-p2.1/test-p2.1-authoritative.mjs',
  '.local-tests/phase2-p2.1/test-p2.1-closure.mjs',
  '.local-tests/phase2-p2.1/test-p2.1-contract-bridge.mjs',
  '.local-tests/phase2-p2.1/test-p2.1-hardening.mjs',
  // Historical Dependencies & Tests: P2.2 (5 files)
  '.local-tests/phase2-p2.2/p2_2-offline-pipeline.mjs',
  '.local-tests/phase2-p2.2/test-p2.2-closure.mjs',
  '.local-tests/phase2-p2.2/test-p2.2-final.mjs',
  '.local-tests/phase2-p2.2/test-p2.2-offline-pipeline.mjs',
  '.local-tests/phase2-p2.2/test-p2.2-state-integrity.mjs',
  // Historical Dependencies & Tests: P2.3 (8 files)
  '.local-tests/phase2-p2.3/ingest-colab-real.mjs',
  '.local-tests/phase2-p2.3/p2_3-colab-importer.mjs',
  '.local-tests/phase2-p2.3/p2_3-local-model-adapter.mjs',
  '.local-tests/phase2-p2.3/vibegraph_colab_p23_export.json',
  '.local-tests/phase2-p2.3/test-p2.3-colab-import.mjs',
  '.local-tests/phase2-p2.3/test-p2.3-evidence-fix.mjs',
  '.local-tests/phase2-p2.3/test-p2.3-local-adapter.mjs',
  '.local-tests/phase2-p2.3/test-p2.3-ollama-native.mjs',
  // Canonical Tool Inventory
  'mcp-server/tool-inventory.json',
];

function sha256File(absPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex').toUpperCase();
}

const missing = [];
for (const rel of MANDATORY_DELIVERABLES) {
  const abs = path.join(rootDir, rel);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    missing.push(rel);
  }
}
assert.equal(missing.length, 0, `Missing mandatory deliverables: ${missing.join(', ')}`);

const sumsAbs = path.join(rootDir, '.local-tests/phase2-p2.4/SHA256SUMS.txt');
const rawLines = fs.readFileSync(sumsAbs, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const checksumMap = new Map();
for (const line of rawLines) {
  const m = line.match(/^([A-Fa-f0-9]{64})\s+(.+)$/);
  assert.ok(m, `Malformed SHA256SUMS line: ${line}`);
  checksumMap.set(m[2].replace(/\\/g, '/'), m[1].toUpperCase());
}

const expectedHashed = MANDATORY_DELIVERABLES.filter((r) => r !== '.local-tests/phase2-p2.4/SHA256SUMS.txt');
const uncovered = expectedHashed.filter((r) => !checksumMap.has(r));
assert.equal(uncovered.length, 0, `Files omitted from SHA256SUMS.txt: ${uncovered.join(', ')}`);

const mismatched = [];
for (const [rel, expectedHash] of checksumMap.entries()) {
  const abs = path.join(rootDir, rel);
  assert.ok(fs.existsSync(abs), `Checksum entry points to missing file: ${rel}`);
  const actualHash = sha256File(abs);
  if (actualHash !== expectedHash) {
    mismatched.push({ rel, expectedHash, actualHash });
  }
}
assert.equal(mismatched.length, 0, `Checksum mismatch: ${JSON.stringify(mismatched)}`);

console.log(JSON.stringify({
  ok: true,
  archiveCompletenessGate: 'PASS',
  mandatoryDeliverablesCount: MANDATORY_DELIVERABLES.length,
  checksumCoveredCount: checksumMap.size,
  mismatches: 0,
}));
