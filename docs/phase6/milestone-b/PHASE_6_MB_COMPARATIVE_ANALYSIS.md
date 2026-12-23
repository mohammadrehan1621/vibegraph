# Phase 6, Milestone B — Comparative Analysis

| Baseline | TP | FN | TN | FP | Unsupported Detection Rate | FPR | FNR | Correctly Bounded Acceptance | Elapsed (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Baseline A** (Existing checks) | `1` | `7` | `4` | `0` | `0.125` (`12.5%`) | `0.00` | `0.875` | `1.00` | `0.0502` |
| **Baseline B** (+ Declaration) | `2` | `6` | `4` | `0` | `0.250` (`25.0%`) | `0.00` | `0.750` | `1.00` | `0.0896` |
| **Baseline C** (+ Lightweight assertions) | `8` | `0` | `4` | `0` | `1.000` (`100.0%`) | `0.00` | `0.000` | `1.00` | `0.1880` |

## Scientific Interpretation
- Within these **12 isolated reconstructed/synthetic fixtures**, lightweight deterministic claim-evidence assertions (**Baseline C**) provided **measurable incremental detection** (`12.5%` → `25.0%` → `100.0%`) with `0` false positives and negligible sub-millisecond overhead (`0.1880 ms`).
- **Critical Boundary:** These fixtures test structured *reconstructions* of known failure modes (`EG-CASE-01`–`EG-CASE-05`) plus 4 unseen controls. They do **not** establish universal detection, real-world production generalization, or scientific superiority.
- No production code changes were made.
