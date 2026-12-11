import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { registerTaskContract } from '../mcp-server/dist/enforcement.js';
import { assessEcosystemHealth, ExecutableLearningRegistry, planIncrementalRecalibration } from '../mcp-server/dist/phase1.js';

const ROOT = resolve(import.meta.dirname, '..');
const base = join(ROOT, '.local-tests', 'p1-integrated-fixture');
rmSync(base, { recursive: true, force: true });
mkdirSync(base, { recursive: true });
execSync('git init', { cwd: base, stdio: 'ignore' });
execSync('git config user.email "test@example.com"', { cwd: base, stdio: 'ignore' });
execSync('git config user.name "Test"', { cwd: base, stdio: 'ignore' });
writeFileSync(join(base, 'README.md'), 'init\n', 'utf8');
execSync('git add README.md && git commit -m "init"', { cwd: base, stdio: 'ignore' });

const cmd = `node -e "if(!require('fs').existsSync('ok.txt'))process.exit(1)"`;
registerTaskContract({
  taskId: 'p1-int',
  projectDir: base,
  scope: 'Integrated Phase One test',
  mandatoryRequirements: ['ok.txt'],
  gates: [{ gateId: 'g-ok', title: 'OK', mandatory: true, dependsOn: [], tool: 'run_gate_check', command: cmd, requiredArtifacts: ['ok.txt'] }],
});

const plan = planIncrementalRecalibration({ projectDir: base, taskId: 'p1-int', changedFiles: ['ok.txt'] });
assert.equal(assessEcosystemHealth({ projectDir: base, taskId: 'p1-int', changedFiles: ['ok.txt'], plan }).overallStatus, 'DEGRADED');

writeFileSync(join(base, 'ok.txt'), 'ok\n', 'utf8');
execSync(`node "${join(ROOT, 'mcp-server', 'dist', 'cli.js')}" gate "${base}" p1-int g-ok "${cmd.replace(/"/g, '\\"')}"`, { stdio: 'ignore' });
const plan2 = planIncrementalRecalibration({ projectDir: base, taskId: 'p1-int', changedFiles: ['ok.txt'] });
const reg = new ExecutableLearningRegistry();
const evSha = createHash('sha256').update(readFileSync(join(base, 'ok.txt'))).digest('hex').toUpperCase();
reg.createCandidate({ lessonId: 'L-1', title: 'Check ok.txt', evidenceRefs: [{ path: join(base, 'ok.txt'), sha256: evSha }], applicability: { filePatterns: ['ok\\.txt$'] }, proposedCheck: { gateId: 'g-ok', command: cmd } });
reg.validateCandidate('L-1');
reg.approveLesson('L-1', 'operator');
const h = assessEcosystemHealth({ projectDir: base, taskId: 'p1-int', changedFiles: ['ok.txt'], plan: plan2, lessonRegistry: reg });
assert.equal(h.overallStatus, 'HEALTHY_WITHIN_TESTED_SCOPE');
assert.equal(h.applicableLessons.length, 1);
reg.revokeLesson('L-1', 'done');
assert.equal(assessEcosystemHealth({ projectDir: base, taskId: 'p1-int', changedFiles: ['ok.txt'], plan: plan2, lessonRegistry: reg }).applicableLessons.length, 0);

// Tampered contract without plan -> BLOCKED
const cPath = join(base, '.vibegraph', 'contracts', 'p1-int.contract.json');
const cObj = JSON.parse(readFileSync(cPath, 'utf8'));
cObj.scope = 'tampered';
writeFileSync(cPath, JSON.stringify(cObj, null, 2), 'utf8');
assert.equal(assessEcosystemHealth({ projectDir: base, taskId: 'p1-int' }).overallStatus, 'BLOCKED');

rmSync(base, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, integratedCandidateVerified: true }));
