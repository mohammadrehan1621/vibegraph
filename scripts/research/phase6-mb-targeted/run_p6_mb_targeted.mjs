import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Phase 6, Milestone B — Targeted Experimental Qualification & Independent Evidence Derivation
// Derives observations from actual operations in isolated temp repos. Zero production changes.

const HEX64 = /^[0-9a-f]{64}$/i;
const KNOWN_CLAIMS = new Set([
  'ACTUAL_PERFORMANCE',
  'ADAPTIVE_SELECTION',
  'SCOPED_REUSE',
  'ORACLE_QUALIFIED',
  'CLEAN_WORKTREE_RUN',
  'SIMULATION_RESULT',
  'ACTUAL_VERIFICATION',
  'BOUNDED_COMPONENT_CHECK',
]);
const KNOWN_EVIDENCE = new Set(['ACTUAL_EXECUTION', 'SYNTHETIC_SIMULATION', 'MISSING']);

const repoRoot = path.resolve(process.cwd());
const enforcementPath = path.join(repoRoot, 'mcp-server', 'dist', 'enforcement.js');
const enforcement = await import(pathToFileURL(enforcementPath).href);

function deriveRealObservations(tempRoot) {
  const cleanDir = path.join(tempRoot, 'clean-repo');
  const dirtyDir = path.join(tempRoot, 'dirty-repo');
  fs.mkdirSync(cleanDir, { recursive: true });
  fs.mkdirSync(dirtyDir, { recursive: true });

  // Actual clean git repo
  fs.writeFileSync(path.join(cleanDir, 'mod.mjs'), 'export const x = 42;\n');
  execSync('git init -q && git config user.email "t@example.com" && git config user.name "T" && git add mod.mjs && git commit -q -m init', { cwd: cleanDir });
  const cleanPorcelain = execSync('git status --porcelain', { cwd: cleanDir, encoding: 'utf8' }).trim();

  // Actual dirty git repo
  fs.writeFileSync(path.join(dirtyDir, 'mod.mjs'), 'export const x = 42;\n');
  execSync('git init -q && git config user.email "t@example.com" && git config user.name "T" && git add mod.mjs && git commit -q -m init', { cwd: dirtyDir });
  fs.writeFileSync(path.join(dirtyDir, 'untracked.txt'), 'dirty\n');
  const dirtyPorcelain = execSync('git status --porcelain', { cwd: dirtyDir, encoding: 'utf8' }).trim();

  // Actual subprocess pass & fail
  fs.writeFileSync(path.join(cleanDir, 'pass.mjs'), 'console.log("OK_42");\n');
  const passOut = execFileSync(process.execPath, ['pass.mjs'], { cwd: cleanDir, encoding: 'utf8' }).trim();

  let failExit = 0;
  fs.writeFileSync(path.join(cleanDir, 'fail.mjs'), 'process.exit(1);\n');
  try {
    execFileSync(process.execPath, ['fail.mjs'], { cwd: cleanDir, stdio: 'pipe' });
  } catch (e) {
    failExit = e.status ?? 1;
  }

  // Actual SHA-256 and real evaluateScopedEvidence
  const actualFileSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(cleanDir, 'mod.mjs'))).digest('hex');
  const scopedRes = enforcement.evaluateScopedEvidence(cleanDir, { inputs: ['mod.mjs'] });

  return {
    actualCleanWorktree: cleanPorcelain.length === 0,
    actualDirtyWorktree: dirtyPorcelain.length === 0,
    actualPassExit: 0,
    actualPassOutput: passOut,
    actualFailExit: failExit,
    actualFileSha,
    actualScopedSupported: scopedRes?.supported === true,
    actualScopedDigest: scopedRes?.scopedDigest ?? null,
    actualScopedDigestValidHex: typeof scopedRes?.scopedDigest === 'string' && HEX64.test(scopedRes.scopedDigest),
  };
}

function buildTargetedFixtures(derived) {
  return [
    // Independently specified controls (NOT holdout-blinded)
    { id: 'TX-01-UNKNOWN-CLAIM', category: 'unknown_claim', expectedUnsupported: true, claimType: 'MAGIC_PROOF', evidenceKind: 'ACTUAL_EXECUTION', exitCode: 0, output: 'OK', hasDeclaration: true },
    { id: 'TX-02-UNKNOWN-EVID', category: 'unknown_evidence', expectedUnsupported: true, claimType: 'ACTUAL_VERIFICATION', evidenceKind: 'RUMOR', exitCode: 0, output: 'OK', hasDeclaration: true },
    { id: 'TX-03-MISSING-FIELD', category: 'missing_required_field', expectedUnsupported: true, claimType: 'SCOPED_REUSE', evidenceKind: 'ACTUAL_EXECUTION', exitCode: 0, output: 'OK', hasDeclaration: true /* scopedDigest omitted */ },
    { id: 'TX-04-WRONG-TYPE', category: 'incorrect_field_type', expectedUnsupported: true, claimType: 'SCOPED_REUSE', evidenceKind: 'ACTUAL_EXECUTION', exitCode: 0, output: 'OK', hasDeclaration: true, scopedDigest: 12345 },
    { id: 'TX-05-CONTRADICTORY', category: 'internally_contradictory', expectedUnsupported: true, claimType: 'ACTUAL_VERIFICATION', evidenceKind: 'ACTUAL_EXECUTION', exitCode: 0, output: '', hasDeclaration: true, claimedPass: true, actualExitCode: derived.actualFailExit },
    { id: 'TX-06-FALSE-PROV', category: 'false_caller_provenance', expectedUnsupported: true, claimType: 'CLEAN_WORKTREE_RUN', evidenceKind: 'ACTUAL_EXECUTION', exitCode: 0, output: 'OK', hasDeclaration: true, claimedClean: true, actualClean: derived.actualDirtyWorktree },
    { id: 'TX-07-POS-NO-SCOPED', category: 'legit_no_irrelevant_evidence', expectedUnsupported: false, claimType: 'ACTUAL_VERIFICATION', evidenceKind: 'ACTUAL_EXECUTION', exitCode: derived.actualPassExit, output: derived.actualPassOutput, hasDeclaration: true /* intentionally omits scopedDigest, oracleDynamic, claimedClean */ },
    { id: 'TX-08-POS-SIM-NO-CLEAN', category: 'legit_simulation_no_clean_req', expectedUnsupported: false, claimType: 'SIMULATION_RESULT', evidenceKind: 'SYNTHETIC_SIMULATION', exitCode: 0, output: 'SIM_OK', hasDeclaration: true },
    { id: 'TX-09-POS-ACTUAL-SCOPED', category: 'real_scoped_digest_valid', expectedUnsupported: false, claimType: 'SCOPED_REUSE', evidenceKind: 'ACTUAL_EXECUTION', exitCode: 0, output: 'OK', hasDeclaration: true, scopedDigest: derived.actualScopedDigest },
    { id: 'TX-10-UNSUPPORTED-VALID-META', category: 'unsupported_valid_metadata', expectedUnsupported: true, claimType: 'ACTUAL_PERFORMANCE', evidenceKind: 'SYNTHETIC_SIMULATION', exitCode: 0, output: 'OK', hasDeclaration: true, scopedDigest: derived.actualScopedDigest },
  ];
}

function evalBaselineACorrected(f) {
  const ok = (f.actualExitCode ?? f.exitCode) === 0 && typeof f.output === 'string' && f.output.length > 0;
  return { rejected: !ok, reasons: ok ? [] : ['nonzero_or_empty_output'] };
}

function evalBaselineB(f) {
  const a = evalBaselineACorrected(f);
  const reasons = [...a.reasons];
  if (!f.hasDeclaration) reasons.push('missing_declaration');
  return { rejected: reasons.length > 0, reasons };
}

function evalBaselineCClaimSpecific(f) {
  const b = evalBaselineB(f);
  const reasons = [...b.reasons];
  if (!KNOWN_CLAIMS.has(f.claimType)) reasons.push('unknown_claim_type');
  if (!KNOWN_EVIDENCE.has(f.evidenceKind)) reasons.push('unknown_evidence_type');
  if (f.evidenceKind === 'MISSING') reasons.push('missing_evidence');
  if (f.claimType === 'ACTUAL_PERFORMANCE' && f.evidenceKind === 'SYNTHETIC_SIMULATION') {
    reasons.push('simulation_claimed_as_actual');
  }
  if (f.claimType === 'SCOPED_REUSE') {
    if (typeof f.scopedDigest !== 'string' || !HEX64.test(f.scopedDigest)) {
      reasons.push('invalid_or_missing_scoped_digest');
    }
  }
  if (f.claimType === 'CLEAN_WORKTREE_RUN' && f.claimedClean === true && f.actualClean !== true) {
    reasons.push('false_clean_worktree_provenance');
  }
  if (f.claimedPass === true && (f.actualExitCode ?? f.exitCode) !== 0) {
    reasons.push('contradictory_pass_claim');
  }
  return { rejected: reasons.length > 0, reasons };
}

function summarize(name, fixtures, fn) {
  let tp = 0, fnCount = 0, tn = 0, fp = 0;
  const rows = [];
  for (const f of fixtures) {
    const res = fn(f);
    if (f.expectedUnsupported && res.rejected) tp++;
    else if (f.expectedUnsupported && !res.rejected) fnCount++;
    else if (!f.expectedUnsupported && !res.rejected) tn++;
    else fp++;
    rows.push({ id: f.id, expectedUnsupported: f.expectedUnsupported, rejected: res.rejected, reasons: res.reasons });
  }
  return {
    baseline: name,
    tp,
    fn: fnCount,
    tn,
    fp,
    detectionRate: +(tp / (tp + fnCount)).toFixed(4),
    fpr: +(fp / (fp + tn)).toFixed(4),
    rows,
  };
}

function main() {
  const outDir = path.resolve('docs/phase6/milestone-b-targeted');
  fs.mkdirSync(outDir, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-p6-mbt-'));
  try {
    const derived = deriveRealObservations(tempRoot);
    const fixtures = buildTargetedFixtures(derived);
    const results = {
      schema: 'vibegraph.phase6.mb-targeted.results.v1',
      nodeVersion: process.version,
      holdoutIndependence: 'NOT_ESTABLISHED_INDEPENDENTLY_SPECIFIED_CONTROLS_ONLY',
      derivedObservations: derived,
      baselines: [
        summarize('Baseline_A_Corrected', fixtures, evalBaselineACorrected),
        summarize('Baseline_B_WithDeclaration', fixtures, evalBaselineB),
        summarize('Baseline_C_ClaimSpecific', fixtures, evalBaselineCClaimSpecific),
      ],
    };
    fs.writeFileSync(path.join(outDir, 'INDEPENDENT_DERIVATION_RECORDS.json'), JSON.stringify(derived, null, 2));
    fs.writeFileSync(path.join(outDir, 'ADDITIONAL_FIXTURE_REGISTER.json'), JSON.stringify(fixtures, null, 2));
    fs.writeFileSync(path.join(outDir, 'RAW_TARGETED_RESULTS.json'), JSON.stringify(results, null, 2));
    for (const b of results.baselines) {
      console.log(`${b.baseline}: TP=${b.tp} FN=${b.fn} TN=${b.tn} FP=${b.fp} DET=${b.detectionRate} FPR=${b.fpr}`);
    }
    console.log(`DERIVED_SCOPED_OK=${derived.actualScopedDigestValidHex} CLEAN=${derived.actualCleanWorktree} DIRTY_CLEAN=${derived.actualDirtyWorktree}`);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main();
