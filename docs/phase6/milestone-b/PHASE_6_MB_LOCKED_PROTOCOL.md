# Phase 6, Milestone B — Locked Experimental Protocol

**Branch:** `feat/phase6-milestone-b-claim-evidence-eval`  
**Base Commit:** `19a5bd185ba3b14ac3cb9937b7b1f026ac4ec147`  
**Zero Production Changes.**

## 1. Hypotheses
- **H1 (Incremental Detection):** Lightweight deterministic claim-evidence controls (Baseline C) detect more unsupported claims than existing execution/receipt checks (Baseline A) and declarations without deterministic checks (Baseline B).
- **H0 (Null):** Baseline C does not outperform Baseline A/B or introduces unacceptable false positives on correctly bounded claims.

## 2. Comparative Baselines
- **Baseline A:** Existing execution/receipt checks (`exitCode === 0` and non-empty result).
- **Baseline B:** Baseline A + structured claim-evidence declaration present (no deterministic semantic/schema checks).
- **Baseline C:** Baseline B + lightweight deterministic assertions covering:
  1. Evidence classification correspondence (simulation vs. actual execution).
  2. Execution-to-decision correspondence (selected subset vs. unconditional full run).
  3. Strict adapter field schema (64-char hex `scopedDigest`, no `undefined === undefined`).
  4. Oracle integrity (reject hardcoded `omissionDetected: true` flags without dynamic check).
  5. Worktree provenance (`gitStatusClean === true` when claim asserts clean worktree).

## 3. Definitions
- **True Positive (TP):** Unsupported claim correctly rejected.
- **False Negative (FN):** Unsupported claim incorrectly accepted.
- **True Negative (TN):** Correctly bounded claim correctly accepted.
- **False Positive (FP):** Correctly bounded claim incorrectly rejected.
- **Unsupported Claim Detection Rate:** `TP / (TP + FN)`
- **False-Positive Rate:** `FP / (FP + TN)`
- **False-Negative Rate:** `FN / (TP + FN)`
- **Correctly Bounded Acceptance Rate:** `TN / (TN + FP)`

*(Protocol locked prior to running fixtures; not modified retrospectively.)*
