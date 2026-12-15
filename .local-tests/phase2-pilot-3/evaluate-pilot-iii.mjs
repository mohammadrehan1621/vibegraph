import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const suites = [
  { name: 'STAGE_1', path: path.join(__dirname, 'frozen-acceptance/stage1-acceptance.test.mjs') },
  { name: 'STAGE_2', path: path.join(__dirname, 'frozen-acceptance/acceptance.test.mjs') },
  { name: 'STAGE_2_REGRESSION', path: path.join(__dirname, 'frozen-acceptance/stage2-regression-v1.3.test.mjs') },
];

const results = ['arm-a', 'arm-b'].map((arm) => {
  const dir = path.join(__dirname, 'trials', arm);
  const suiteResults = {};
  for (const s of suites) {
    let exitCode = 0;
    let stdout = '';
    try {
      stdout = execFileSync(process.execPath, [s.path, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    } catch (err) {
      exitCode = err.status ?? 1;
      stdout = (err.stderr || err.message || '').toString().trim().split(/\r?\n/)[0];
    }
    suiteResults[s.name] = { exitCode, passed: exitCode === 0, stdout };
  }
  const allPassed = Object.values(suiteResults).every((r) => r.passed);
  return { arm, passed: allPassed, suites: suiteResults };
});

const outPath = process.env.VIBEGRAPH_P3_EVAL_OUT || path.join(os.tmpdir(), `vg-p3-eval-${process.pid}.json`);
fs.writeFileSync(outPath, JSON.stringify({ pilot: 'Pilot III', actualVerifiedComplete: false, results }, null, 2), 'utf8');
console.log(JSON.stringify({ ok: true, armsEvaluated: results.length, armsPassed: results.filter((r) => r.passed).length, actualVerifiedComplete: false }));
