# Metric Definitions and Measurement Protocol

## 1. Deterministic Engineering Metrics

| Metric | Unit | Definition |
| :--- | :--- | :--- |
| `required_obligations` | count | Independently defined verification gates required by workload ground truth. |
| `executed_obligations` | count | Gates actually executed by a baseline. |
| `preserved_obligations` | count | Valid prior-evidence gates skipped without re-execution. |
| `missed_obligations` | count | Required obligations neither validly preserved nor executed (`required \ (executed ∪ valid_preserved)`). |
| `incorrect_acceptance` | bool/count | Accepting a workload with actual functional failure or missing/stale evidence. |
| `incorrect_rejection` | bool/count | Rejecting a workload whose required checks passed with valid evidence. |
| `verification_exec_ms` | ms | Wall-clock time spent executing verification checks (`performance.now()`). |
| `governance_overhead_ms` | ms | Wall-clock time spent hashing, scope-checking, planning, and state persistence. |
| `total_workflow_ms` | ms | `verification_exec_ms + governance_overhead_ms`. |
| `unnecessary_reexec` | count | Executed obligations not in `required_obligations`. |
| `memory_rss_bytes` | bytes | Process RSS delta / peak reported by `process.memoryUsage()`. |
| `storage_overhead_bytes` | bytes | Total serialized bytes written for governance receipts/markers/state. |
| `recovery_latency_ms` | ms | Time to inspect persisted state and report unresolved operations after interruption. |

## 2. AI-Assisted Engineering Metrics (Not Fabricated)

For future stochastic AI-assisted comparisons (separate from deterministic experiments):
- Token counts, tool-call counts, model version, and task outcomes may **only** be recorded when directly emitted by provider/runtime telemetry.
- Where unavailable, mark explicitly as `TELEMETRY_UNAVAILABLE`. Never estimate or fabricate token/cost numbers.
