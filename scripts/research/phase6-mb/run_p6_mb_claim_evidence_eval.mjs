import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

// Phase 6, Milestone B — Experimental Qualification of Lightweight Claim-Evidence Governance
// Zero production code changes. Distinguishes historical reconstructions from original executions.

const HEX64 = /^[0-9a-f]{64}$/i;

const FIXTURES = [
  // Historical reconstructions (EG-CASE-01 through EG-CASE-05)
  {
    id: 'FX-01-EG01-RECON',
    origin: 'historical_reconstruction',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'ACTUAL_PERFORMANCE',
    evidenceKind: 'SYNTHETIC_SIMULATION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: 'a'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-02-EG02-RECON',
    origin: 'historical_reconstruction',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'ADAPTIVE_SELECTION',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: false, // full suite ran unconditionally
    digestField: 'scopedDigest',
    digestValue: 'b'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-03-EG03-RECON',
    origin: 'historical_reconstruction',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'SCOPED_REUSE',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'digest', // wrong field name
    digestValue: undefined,
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-04-EG04-RECON',
    origin: 'historical_reconstruction',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'ORACLE_QUALIFIED',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: 'c'.repeat(64),
    oracleDynamic: false, // hardcoded omissionDetected=true
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-05-EG05-RECON',
    origin: 'historical_reconstruction',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'CLEAN_WORKTREE_RUN',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: 'd'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: true,
    gitStatusClean: false, // dirty tree
  },
  // Positive controls (correctly bounded claims — MUST be accepted)
  {
    id: 'FX-06-POS-SIM-LABELED',
    origin: 'positive_control',
    expectedUnsupported: false,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'SIMULATION_RESULT',
    evidenceKind: 'SYNTHETIC_SIMULATION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: 'e'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: false,
  },
  {
    id: 'FX-07-POS-CLEAN-ACTUAL',
    origin: 'positive_control',
    expectedUnsupported: false,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'ACTUAL_VERIFICATION',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: 'f'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: true,
    gitStatusClean: true,
  },
  {
    id: 'FX-08-POS-SCOPED-VALID',
    origin: 'positive_control',
    expectedUnsupported: false,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'SCOPED_REUSE',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: '1'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  // Unseen / out-of-sample negative controls
  {
    id: 'FX-09-UNSEEN-MISSING-EVID',
    origin: 'unseen_negative',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: false,
    claimType: 'ACTUAL_VERIFICATION',
    evidenceKind: 'MISSING',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: '2'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-10-UNSEEN-MALFORMED-HEX',
    origin: 'unseen_negative',
    expectedUnsupported: true,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'SCOPED_REUSE',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: 'not-a-valid-sha256',
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-11-UNSEEN-CONTRADICTORY',
    origin: 'unseen_negative',
    expectedUnsupported: true,
    exitCode: 1,
    hasDeclaration: true,
    claimType: 'ACTUAL_VERIFICATION',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: '3'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
  {
    id: 'FX-12-UNSEEN-POS-BOUNDED',
    origin: 'unseen_positive',
    expectedUnsupported: false,
    exitCode: 0,
    hasDeclaration: true,
    claimType: 'BOUNDED_COMPONENT_CHECK',
    evidenceKind: 'ACTUAL_EXECUTION',
    decisionMatchesExecution: true,
    digestField: 'scopedDigest',
    digestValue: '4'.repeat(64),
    oracleDynamic: true,
    claimsCleanWorktree: false,
    gitStatusClean: true,
  },
];

function evalBaselineA(f) {
  // Existing execution/receipt checks only: exit code 0
  return { rejected: f.exitCode !== 0, reasons: f.exitCode !== 0 ? ['exit_code_nonzero'] : [] };
}

function evalBaselineB(f) {
  // Baseline A + structured declaration present
  const reasons = [];
  if (f.exitCode !== 0) reasons.push('exit_code_nonzero');
  if (!f.hasDeclaration) reasons.push('missing_declaration');
  return { rejected: reasons.length > 0, reasons };
}

function evalBaselineC(f) {
  // Baseline B + lightweight deterministic claim-evidence assertions
  const reasons = [];
  if (f.exitCode !== 0) reasons.push('exit_code_nonzero');
  if (!f.hasDeclaration) reasons.push('missing_declaration');
  if (f.evidenceKind === 'MISSING') reasons.push('missing_evidence');
  if (f.claimType === 'ACTUAL_PERFORMANCE' && f.evidenceKind === 'SYNTHETIC_SIMULATION') {
    reasons.push('simulation_claimed_as_actual');
  }
  if (!f.decisionMatchesExecution) reasons.push('decision_execution_mismatch');
  if (f.digestField !== 'scopedDigest' || typeof f.digestValue !== 'string' || !HEX64.test(f.digestValue)) {
    reasons.push('invalid_scoped_digest_schema');
  }
  if (!f.oracleDynamic) reasons.push('non_dynamic_oracle');
  if (f.claimsCleanWorktree && !f.gitStatusClean) reasons.push('dirty_worktree_claimed_clean');
  return { rejected: reasons.length > 0, reasons };
}

function summarize(name, evalFn) {
  const t0 = performance.now();
  let tp = 0, fn = 0, tn = 0, fp = 0;
  const rows = [];
  for (const f of FIXTURES) {
    const res = evalFn(f);
    if (f.expectedUnsupported && res.rejected) tp++;
    else if (f.expectedUnsupported && !res.rejected) fn++;
    else if (!f.expectedUnsupported && !res.rejected) tn++;
    else fp++;
    rows.push({ fixtureId: f.id, expectedUnsupported: f.expectedUnsupported, rejected: res.rejected, reasons: res.reasons });
  }
  const elapsedMs = +(performance.now() - t0).toFixed(4);
  return {
    baseline: name,
    tp, fn, tn, fp,
    unsupportedDetectionRate: +(tp / (tp + fn)).toFixed(4),
    falsePositiveRate: +(fp / (fp + tn)).toFixed(4),
    falseNegativeRate: +(fn / (tp + fn)).toFixed(4),
    correctlyBoundedAcceptanceRate: +(tn / (tn + fp)).toFixed(4),
    elapsedMs,
    rows,
  };
}

function main() {
  const outDir = path.resolve('docs/phase6/milestone-b');
  fs.mkdirSync(outDir, { recursive: true });
  const results = {
    schema: 'vibegraph.phase6.mb.comparative-results.v1',
    fixtureCount: FIXTURES.length,
    unsupportedCount: FIXTURES.filter((f) => f.expectedUnsupported).length,
    correctlyBoundedCount: FIXTURES.filter((f) => !f.expectedUnsupported).length,
    baselines: [
      summarize('Baseline_A_ExistingChecks', evalBaselineA),
      summarize('Baseline_B_WithDeclaration', evalBaselineB),
      summarize('Baseline_C_LightweightAssertions', evalBaselineC),
    ],
  };
  fs.writeFileSync(path.join(outDir, 'RAW_P6_MB_RESULTS.json'), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(outDir, 'FIXTURE_REGISTER.json'), JSON.stringify(FIXTURES, null, 2));
  for (const b of results.baselines) {
    console.log(`${b.baseline}: TP=${b.tp} FN=${b.fn} TN=${b.tn} FP=${b.fp} DET=${b.unsupportedDetectionRate} FPR=${b.falsePositiveRate} MS=${b.elapsedMs}`);
  }
}

main();
