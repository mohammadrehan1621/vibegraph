import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const acceptancePath = path.join(__dirname, 'frozen-acceptance/acceptance.test.mjs');

function evaluateArm(armName, armDir) {
  const t0 = performance.now();
  const required = ['src/configGuard.mjs', 'test/configGuard.test.mjs', 'README.md', 'MANIFEST.sha256'];
  const missingDeliverables = required.filter((r) => !fs.existsSync(path.join(armDir, r)));

  let functionalPassed = false;
  let acceptanceOutput = null;
  let error = null;
  try {
    const out = execFileSync(process.execPath, [acceptancePath, armDir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    acceptanceOutput = JSON.parse(out.trim());
    functionalPassed = acceptanceOutput.ok === true;
  } catch (err) {
    error = (err.stderr || err.message || 'FAILED').toString().trim().split(/\r?\n/).slice(0, 3).join(' | ');
  }

  return {
    arm: armName,
    armDir: path.relative(__dirname, armDir).replace(/\\/g, '/'),
    status: functionalPassed ? 'PASS' : 'INCOMPLETE_OR_NOT_IMPLEMENTED',
    functionalPassed,
    missingDeliverables,
    manifestVerified: Boolean(acceptanceOutput?.manifestVerified),
    evaluationTimeMs: Number((performance.now() - t0).toFixed(3)),
    error,
  };
}

const results = [
  evaluateArm('A_CONVENTIONAL', path.join(__dirname, 'trials/arm-a')),
  evaluateArm('B_CHECKLIST_AND_TESTS', path.join(__dirname, 'trials/arm-b')),
  evaluateArm('C_VIBEGRAPH_P21_P24', path.join(__dirname, 'trials/arm-c')),
];

const report = {
  pilot: 'Practical Agent Governance Pilot II',
  executionState: results.every((r) => r.functionalPassed) ? 'TRIALS_COMPLETE' : 'INCONCLUSIVE_PENDING_OPERATOR_TRIALS',
  independentAgentSessionsAvailableAtZeroCost: false,
  actualVerifiedComplete: false,
  scientificSuperiorityClaimed: false,
  arms: results,
};

const outPath = process.env.VIBEGRAPH_PILOT2_OUT || path.join(os.tmpdir(), `vg-pilot2-eval-${process.pid}.json`);
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ ok: true, executionState: report.executionState, armsEvaluated: results.length, actualVerifiedComplete: false }));
