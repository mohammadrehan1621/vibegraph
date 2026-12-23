# Phase 6, Milestone B — Findings Correspondence Mapping

Both the original Milestone B record (`ce3ec27dcdba94c50c591771a83f9a48f54fe979`) and the targeted qualification record (`f45a53ed0012315f8e02590bda370b7cb1e41693`) are preserved unchanged. This documentary mapping reconciles identifier usage (`EG-BT-Q05`):

| Identifier | Original Review Theme | Targeted Reconciliation Status |
| :--- | :--- | :--- |
| **EG-B-IR01** | Baseline A protocol/code discrepancy | `ADDRESSED` via separately identified `Baseline_A_Corrected` (`exitCode === 0 && output.length > 0`). |
| **EG-B-IR02** | Caller-supplied Boolean assertions | `ADDRESSED_BOUNDED` via `deriveRealObservations()` (real `git`, real subprocess, real SHA-256, real `evaluateScopedEvidence()`). |
| **EG-B-IR03** | Claim-specific applicability | `ADDRESSED` via `Baseline_C_ClaimSpecific` (`TX-07`, `TX-08` accepted with `FP = 0`). |
| **EG-B-IR04** | Additional negative controls | `ADDRESSED` via `TX-01`–`TX-10` independently specified controls. |
| **EG-B-IR05** | Holdout independence | `RETAINED_LIMITATION` (`HOLDOUT_INDEPENDENCE: NOT_ESTABLISHED`). |
| **EG-B-IR06** | Immutable protocol before execution | `ADDRESSED` via separate prior protocol commit `1d25326284306f941ee77cf7924d13b841e62f0f`. |
