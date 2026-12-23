import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

// Phase 7, Stage 7.2 — Practical Institutional Engineering Qualification Harness
// Representative ANOMESHDB & RQLSecurity workflows in isolated disposable environments.
// Zero sibling repository access/modification. Zero production code changes.

const repoRoot = path.resolve(process.cwd());
const outDir = path.join(repoRoot, 'docs', 'phase7', 'stage7.2');
fs.mkdirSync(outDir, { recursive: true });

const enforcement = await import(pathToFileURL(path.join(repoRoot, 'mcp-server', 'dist', 'enforcement.js')).href);
const HEX64 = /^[0-9a-f]{64}$/i;

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function runNode(cwd, script) {
  const t0 = performance.now();
  try {
    execFileSync(process.execPath, [script], { cwd, stdio: 'pipe' });
    return { exitCode: 0, ms: +(performance.now() - t0).toFixed(4) };
  } catch (err) {
    return { exitCode: err.status ?? 1, ms: +(performance.now() - t0).toFixed(4) };
  }
}

function runAnomeshDbWorkflow(tempRoot) {
  const dir = path.join(tempRoot, 'anomeshdb-sim');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify({ epoch: 7, records: 1024, integrity: 'ok' }));
  fs.writeFileSync(
    path.join(dir, 'verify-state.mjs'),
    `import fs from 'node:fs'; import assert from 'node:assert/strict'; const s = JSON.parse(fs.readFileSync('snapshot.json','utf8')); assert.equal(s.integrity, 'ok');\n`
  );

  // Ordinary baseline verification
  const ordRun = runNode(dir, 'verify-state.mjs');

  // VibeGraph-assisted: scoped evidence + operation continuity marker + negative control
  const tVg0 = performance.now();
  const scopeBefore = enforcement.evaluateScopedEvidence(dir, { inputs: ['snapshot.json'] });
  if (!scopeBefore.supported || !HEX64.test(scopeBefore.scopedDigest)) {
    throw new Error('ANOMESHDB scopedDigest invalid');
  }
  const op = enforcement.beginVerificationOperation(dir, { taskId: 'ANOMESHDB-STATE-7', gateId: 'verify-state', command: 'node verify-state.mjs' });
  const inFlight = enforcement.getInFlightOperations(dir, 'ANOMESHDB-STATE-7');
  const vgRun = runNode(dir, 'verify-state.mjs');
  const vgTotalMs = +(performance.now() - tVg0).toFixed(4);

  // Negative control: silently mutate snapshot.json (keeping integrity='ok' so naive test passes)
  fs.writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify({ epoch: 7, records: 999, integrity: 'ok' }));
  const ordAfterMut = runNode(dir, 'verify-state.mjs'); // naive test still exits 0!
  const scopeAfterMut = enforcement.evaluateScopedEvidence(dir, { inputs: ['snapshot.json'] });
  const detectedSilentMutation = scopeAfterMut.scopedDigest !== scopeBefore.scopedDigest;

  return {
    schema: 'vibegraph.phase7.s72.anomeshdb.v1',
    workflow: 'state-integrity-and-recovery-evidence (isolated disposable simulation)',
    siblingRepoAccessed: false,
    ordinaryBaseline: { exitCode: ordRun.exitCode, elapsedMs: ordRun.ms, silentMutationExitCode: ordAfterMut.exitCode },
    vibeGraphAssisted: {
      exitCode: vgRun.exitCode,
      elapsedMs: vgTotalMs,
      overheadMs: +(vgTotalMs - vgRun.ms).toFixed(4),
      scopedDigestBefore: scopeBefore.scopedDigest,
      scopedDigestAfterMutation: scopeAfterMut.scopedDigest,
      inFlightMapValid: inFlight instanceof Map && inFlight.size >= 1,
      operationIdPresent: Boolean(op?.operationId ?? op?.id),
      detectedSilentMutation,
    },
    manualInterventionRequired: false,
  };
}

function runRqlSecurityWorkflow(tempRoot) {
  const dir = path.join(tempRoot, 'rqlsecurity-sim');
  fs.mkdirSync(dir, { recursive: true });
  const initialPolicy = JSON.stringify({ policyVersion: '1.0', allowUnsigned: false, minKeyBits: 256 });
  fs.writeFileSync(path.join(dir, 'policy.json'), initialPolicy);
  fs.writeFileSync(
    path.join(dir, 'verify-policy.mjs'),
    `import fs from 'node:fs'; import assert from 'node:assert/strict'; const p = JSON.parse(fs.readFileSync('policy.json','utf8')); assert.equal(p.allowUnsigned, false);\n`
  );

  // Ordinary baseline verification
  const ordRun = runNode(dir, 'verify-policy.mjs');

  // VibeGraph-assisted: scoped evidence + SHA-256 artifact hash
  const tVg0 = performance.now();
  const initialSha = sha256(fs.readFileSync(path.join(dir, 'policy.json')));
  const scopeBefore = enforcement.evaluateScopedEvidence(dir, { inputs: ['policy.json'] });
  const vgRun = runNode(dir, 'verify-policy.mjs');
  const vgTotalMs = +(performance.now() - tVg0).toFixed(4);

  // Negative control: weaken security policy artifact (allowUnsigned: true)
  fs.writeFileSync(path.join(dir, 'policy.json'), JSON.stringify({ policyVersion: '1.0', allowUnsigned: true, minKeyBits: 256 }));
  const ordAfterTamper = runNode(dir, 'verify-policy.mjs'); // exits 1
  const scopeAfterTamper = enforcement.evaluateScopedEvidence(dir, { inputs: ['policy.json'] });
  const tamperedSha = sha256(fs.readFileSync(path.join(dir, 'policy.json')));

  return {
    schema: 'vibegraph.phase7.s72.rqlsecurity.v1',
    workflow: 'security-invariant-and-artifact-integrity (isolated disposable simulation)',
    siblingRepoAccessed: false,
    ordinaryBaseline: { exitCode: ordRun.exitCode, elapsedMs: ordRun.ms, tamperExitCode: ordAfterTamper.exitCode },
    vibeGraphAssisted: {
      exitCode: vgRun.exitCode,
      elapsedMs: vgTotalMs,
      overheadMs: +(vgTotalMs - vgRun.ms).toFixed(4),
      initialPolicySha256: initialSha,
      tamperedPolicySha256: tamperedSha,
      scopedDigestBefore: scopeBefore.scopedDigest,
      scopedDigestAfterTamper: scopeAfterTamper.scopedDigest,
      detectedTamperByDigest: scopeAfterTamper.scopedDigest !== scopeBefore.scopedDigest,
    },
    manualInterventionRequired: false,
  };
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p7-s72-'));
try {
  const anomesh = runAnomeshDbWorkflow(tempRoot);
  const rqlsec = runRqlSecurityWorkflow(tempRoot);
  fs.writeFileSync(path.join(outDir, 'ANOMESHDB_PRACTICAL_QUALIFICATION_RESULTS.json'), JSON.stringify(anomesh, null, 2));
  fs.writeFileSync(path.join(outDir, 'RQLSECURITY_PRACTICAL_QUALIFICATION_RESULTS.json'), JSON.stringify(rqlsec, null, 2));
  console.log(
    `P7_S72_DONE ANOMESH_MUT_DETECTED=${anomesh.vibeGraphAssisted.detectedSilentMutation} ` +
    `ANOMESH_ORD_MUT_EXIT=${anomesh.ordinaryBaseline.silentMutationExitCode} ` +
    `RQLSEC_TAMPER_DETECTED=${rqlsec.vibeGraphAssisted.detectedTamperByDigest} ` +
    `RQLSEC_ORD_TAMPER_EXIT=${rqlsec.ordinaryBaseline.tamperExitCode}`
  );
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
