# Original and Corrected Baseline Correspondence

| Baseline | Original MB Definition | Targeted Qualification Definition | Results (10 Targeted Fixtures: 7 Unsupported, 3 Legit) |
| :--- | :--- | :--- | :--- |
| **Baseline A** | `exitCode === 0` only (preserved unchanged) | `Baseline_A_Corrected`: `exitCode === 0 && output.length > 0` | `TP=1, FN=6, TN=3, FP=0, DET=0.1429, FPR=0` |
| **Baseline B** | Baseline A + declaration present | `Baseline_B_WithDeclaration`: Corrected A + declaration | `TP=1, FN=6, TN=3, FP=0, DET=0.1429, FPR=0` |
| **Baseline C** | Uniform deterministic assertions | `Baseline_C_ClaimSpecific`: claim-specific assertions only | `TP=7, FN=0, TN=3, FP=0, DET=1.0000, FPR=0` |

## Residual Qualifications
- `EG-A-Q01`–`EG-A-Q04` and `EG-B-Q01`–`EG-B-Q04` remain preserved unchanged.
- `EG-BT-Q01`: Independently specified fixtures are **not** a blinded or protected holdout set.
- `EG-BT-Q02`: Zero production integration performed; real-world false-positive rates remain unestablished.

## Bounded Acceptance Recommendation
Apply the research stopping rule: **targeted qualification is complete with zero production changes** and supports bounded research acceptance of Phase 6 Milestone B without pursuing indefinite corrective cycles.
