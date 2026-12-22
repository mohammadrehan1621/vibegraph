# A56 Independent Findings Reconciliation — Stage 5.6 Milestone B

| Finding | Status in Milestone B | Evidence / Resolution |
| :--- | :--- | :--- |
| **A56-IR-001** (Actual production mechanism execution) | `ADDRESSED_DIRECT_MODULE` | `run_s56_mb_actual_harness.mjs` imports and invokes real `mcp-server/dist/enforcement.js`, `dependency-graph.js`, and `verification-planner.js`. |
| **A56-IR-002 / A56-IR-003** (Baseline fidelity) | `ADDRESSED_WITH_LIMITATIONS` | Baselines A/B execute real commands (equivalence noted); C uses real Stage 5.1; D uses real integrated modules. Full live MCP transport overhead deferred. |
| **A56-IR-004** (Independent coverage oracle) | `ADDRESSED` | `INDEPENDENT_COVERAGE_ORACLE_SPECIFICATION.md` + `ORACLE-NEG-CTRL` negative control verifies omission detection (`missedCount > 0`). |
| **A56-IR-005 / A56-IR-006** (Actual workloads) | `ADDRESSED` | Real isolated JS files and real `node` subprocess commands; real assertion failure (`exit 1`) in `AW05`. No artificial durations. |
| **A56-IR-007** (Operational continuity) | `ADDRESSED_BOUNDED` | `AW08` calls `beginVerificationOperation` and verifies unresolved state from a **separate independent child process** (`getInFlightOperations`). `FR54-Q01`–`FR54-Q04` preserved. |
| **A56-IR-008** (Outcome correctness) | `ADDRESSED` | Independent expected outcomes defined before execution; all adverse/neutral outcomes preserved. |
| **A56-IR-009** (Measurement integrity) | `ADDRESSED_BOUNDED` | Real wall-clock, CPU, sampled peak RSS, storage bytes, and 3-rep counterbalanced order. AI telemetry marked `TELEMETRY_UNAVAILABLE`. |
| **A56-IR-010** (Provenance) | `ADDRESSED` | Clean detached worktree verification, actual compiled-module hashes, and agent-executed Git preservation diff recorded. |
