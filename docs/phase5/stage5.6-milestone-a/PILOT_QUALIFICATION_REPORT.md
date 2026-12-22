# Pilot Qualification Report — Stage 5.6 Milestone A

> **Scope Warning:** Pilot results establish **feasibility, reproducibility, and fairness of the experimental harness ONLY**. They do **not** establish general or scientific superiority.

## 1. Execution Summary
- **Harness:** `scripts/research/stage5.6-ma/run_s56_ma_pilot.mjs`
- **Raw Output:** `scripts/research/stage5.6-ma/RAW_PILOT_RESULTS.json` (`40` records = `10` workloads × `4` baselines)
- **Runtime:** Node.js `v26.7.0`
- **AI Telemetry:** `TELEMETRY_UNAVAILABLE` (not fabricated)

## 2. Representative Pilot Observations (Agent-Executed)

| Workload | Baseline A (`exec / pres / ms`) | Baseline B (`exec / pres / ms`) | Baseline C (`exec / pres / ms`) | Baseline D (`exec / pres / ms`) | Control Outcome |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **W01** (localized) | `4 / 0 / 13.10` | `4 / 0 / 12.12` | `1 / 3 / 3.28` | `1 / 3 / 4.82` | All accepted |
| **W03** (docs-only) | `4 / 0 / 12.47` | `4 / 0 / 12.30` | `1 / 3 / 3.08` | `1 / 3 / 4.81` | All accepted |
| **W04** (broad config) | `4 / 0 / 12.56` | `4 / 0 / 13.25` | `4 / 0 / 14.44` | `4 / 0 / 13.70` | Unfavorable: D slightly slower than B |
| **W06** (failure control) | `4 / 0 / 13.24` | `4 / 0 / 12.71` | `1 / 3 / 3.06` | `1 / 3 / 5.10` | All rejected (`acc=false`) |
| **W07** (interrupted) | `0 / 0 / 0.66` | `0 / 0 / 0.45` | `0 / 0 / 0.43` | `0 / 0 / 1.37` | Only D marks `unresolvedVisible=true` |
| **W08** (unchanged) | `4 / 0 / 12.09` | `4 / 0 / 13.17` | `0 / 4 / 0.04` | `0 / 4 / 1.55` | All accepted |
| **W09** (uncertainty) | `4 / 0 / 12.99` | `4 / 0 / 12.07` | `4 / 0 / 12.98` | `4 / 0 / 13.97` | Conservative fallback (`4` gates) |
| **W10** (tiny suite) | `4 / 0 / 1.93` | `4 / 0 / 0.82` | `1 / 3 / 0.23` | `1 / 3 / 1.82` | **Adverse:** B (`0.82ms`) beats D (`1.82ms`) |

## 3. Pilot Qualification Findings
1. **Feasibility:** All 4 baselines (A–D) are technically feasible without modifying production code.
2. **Outcome Discrimination:** Negative control (`W06`), recovery control (`W07`), and uncertainty fallback (`W09`) behave as designed.
3. **Adverse Outcomes Preserved:** `W04` and `W10` demonstrate real conditions where Baseline D's planning/receipt overhead exceeds its savings.
4. **Fairness & Next Step:** Multi-repetition randomized campaigns across larger realistic repos are needed before drawing general performance conclusions.
