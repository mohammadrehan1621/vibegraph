import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const MANDATORY_PILOT_II_DELIVERABLES = [
  '.local-tests/handover/AGENTS.md',
  '.local-tests/handover/DECISION_LOG.md',
  '.local-tests/phase2-pilot-2/ANTIGRAVITY_TRIAL_EXECUTION_GUIDE.md',
  '.local-tests/phase2-pilot-2/KNOWN_LIMITATIONS.md',
  '.local-tests/phase2-pilot-2/OPERATOR_TRIAL_INSTRUCTIONS.md',
  '.local-tests/phase2-pilot-2/PILOT_II_PROTOCOL.md',
  '.local-tests/phase2-pilot-2/PILOT_II_PROTOCOL_SUPPLEMENT_v1.1.md',
  '.local-tests/phase2-pilot-2/PILOT_II_PROTOCOL_SUPPLEMENT_v1.2.md',
  '.local-tests/phase2-pilot-2/README.md',
  '.local-tests/phase2-pilot-2/evaluate-pilot-ii.mjs',
  '.local-tests/phase2-pilot-2/snapshot-stage1.mjs',
  '.local-tests/phase2-pilot-2/verify-pilot-ii-archive.mjs',
  '.local-tests/phase2-pilot-2/evidence/pilot_ii_baseline_evaluation.json',
  '.local-tests/phase2-pilot-2/frozen-acceptance/acceptance.test.mjs',
  '.local-tests/phase2-pilot-2/frozen-acceptance/stage1-acceptance.test.mjs',
  '.local-tests/phase2-pilot-2/prompts/ARM_A_STAGE1_PROMPT.md',
  '.local-tests/phase2-pilot-2/prompts/ARM_A_STAGE2_REVISION_PROMPT.md',
  '.local-tests/phase2-pilot-2/prompts/ARM_B_STAGE1_PROMPT.md',
  '.local-tests/phase2-pilot-2/prompts/ARM_B_STAGE2_REVISION_PROMPT.md',
  '.local-tests/phase2-pilot-2/prompts/ARM_C_STAGE1_PROMPT.md',
  '.local-tests/phase2-pilot-2/prompts/ARM_C_STAGE2_REVISION_PROMPT.md',
  '.local-tests/phase2-pilot-2/starter-template/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/trials/arm-a/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/trials/arm-b/src/configGuard.mjs',
  '.local-tests/phase2-pilot-2/trials/arm-c/src/configGuard.mjs',
  '.local-tests/phase2-p2.4/p2_4-contradiction-engine.mjs',
  '.local-tests/phase2-p2.4/p2_4-multiturn-providers.mjs',
  '.local-tests/phase2-p2.4/p2_4-multiturn-engine.mjs',
  '.local-tests/phase2-p2.3/p2_3-local-model-adapter.mjs',
  '.local-tests/phase2-p2.2/p2_2-offline-pipeline.mjs',
  '.local-tests/phase2-p2.1/p2_1-contract-bridge.mjs',
  '.local-tests/intent-compiler-cycle02/cycle02-engine.mjs',
  'mcp-server/tool-inventory.json',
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

// Pre-trial concealment & path checks
const s1Acc = fs.readFileSync(path.join(__dirname, 'frozen-acceptance/stage1-acceptance.test.mjs'), 'utf8');
assert.equal(/strictKeys/i.test(s1Acc), false, 'Stage 1 acceptance must not disclose strictKeys');
const armB1 = fs.readFileSync(path.join(__dirname, 'prompts/ARM_B_STAGE1_PROMPT.md'), 'utf8');
assert.ok(armB1.includes('stage1-acceptance.test.mjs'), 'Arm B Stage 1 must reference stage1-acceptance.test.mjs');
const armC1 = fs.readFileSync(path.join(__dirname, 'prompts/ARM_C_STAGE1_PROMPT.md'), 'utf8');
assert.ok(armC1.includes('../../../phase2-p2.4/p2_4-multiturn-engine.mjs'), 'Arm C Stage 1 must use ../../../phase2-p2.4/p2_4-multiturn-engine.mjs');
assert.ok(fs.existsSync(path.resolve(__dirname, 'trials/arm-c', '../../../phase2-p2.4/p2_4-multiturn-engine.mjs')), 'Arm C relative P2.4 engine path must resolve');

console.log(JSON.stringify({ ok: true, pilotIIArchiveGate: 'PASS', mandatoryCount: MANDATORY_PILOT_II_DELIVERABLES.length, checksumCount: map.size, mismatches: 0 }));
