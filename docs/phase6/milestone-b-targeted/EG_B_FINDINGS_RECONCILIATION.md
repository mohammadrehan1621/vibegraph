# Phase 6, Milestone B — Targeted Findings Reconciliation (`EG-B-IR01`–`EG-B-IR06`)

| Finding | Status | Resolution / Honest Boundary |
| :--- | :--- | :--- |
| **EG-B-IR01** (Baseline A protocol/code discrepancy) | `ADDRESSED` | Original exit-code-only Baseline A preserved unchanged. Separately identified `Baseline_A_Corrected` enforces `exitCode === 0 && output.length > 0`. |
| **EG-B-IR02** (Caller-supplied booleans) | `ADDRESSED_BOUNDED` | `deriveRealObservations()` executes real `git init`/`status --porcelain`, real `node` subprocesses, real SHA-256 hashing, and real `evaluateScopedEvidence()`. |
| **EG-B-IR03** (Claim-specific applicability) | `ADDRESSED` | `Baseline_C_ClaimSpecific` only requires `scopedDigest` for `SCOPED_REUSE` and `gitStatusClean` for `CLEAN_WORKTREE_RUN`; `TX-07` and `TX-08` pass with `FP = 0`. |
| **EG-B-IR04** (Additional negative controls) | `ADDRESSED` | Added 10 independently specified controls (`TX-01`–`TX-10`) covering unknown claim/evidence types, missing/wrong-type fields, contradiction, false provenance, and valid metadata with unsupported claim. |
| **EG-B-IR05** (Holdout independence) | `RETAINED_LIMITATION` | Explicitly classified as `NOT_ESTABLISHED_INDEPENDENTLY_SPECIFIED_CONTROLS_ONLY`; no blinded/protected holdout claimed. |
| **EG-B-IR06** (Immutable protocol before execution) | `ADDRESSED` | Locked protocol committed separately at `1d25326284306f941ee77cf7924d13b841e62f0f` prior to executing the targeted harness. |
