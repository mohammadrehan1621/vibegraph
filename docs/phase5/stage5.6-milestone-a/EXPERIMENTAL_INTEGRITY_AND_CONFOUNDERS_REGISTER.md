# Experimental Integrity and Confounders Register

## 1. Integrity Controls
- **Exact identities:** Record Git commit SHA, `node --version`, OS/platform, and SHA-256 of compiled `mcp-server/dist/enforcement.js` and `src/governance/independent-authority.mjs`.
- **Equivalent workloads:** All baselines execute against the same isolated fixture definitions and independently declared expected obligations.
- **Controls:** W06 serves as a negative control (functional failure); W05 as missing/stale evidence control; W07 as interrupted verification control; W08 as unchanged-state positive control.
- **Raw preservation:** Preserve raw JSON pilot outputs verbatim, including unfavorable results (e.g., W04 broad change, W10 tiny suite where overhead exceeds savings).
- **Exclusion criteria:** Only infrastructure crashes (e.g., disk full, killed runner) may be excluded, and must still be logged. Slow, neutral, or adverse results are never excluded.

## 2. Known Confounders
| Confounder | Risk | Mitigation in Milestone A / Future Campaign |
| :--- | :--- | :--- |
| Warm vs. cold filesystem/OS cache | Skews wall-clock timings on small fixtures | Record execution order; future campaign runs warm-up + randomized interleaving with ≥10 repetitions |
| Node.js startup & JIT variance | High relative noise on sub-millisecond checks | Report both per-workload raw timings and median/range; avoid claiming superiority from single-run sub-ms deltas |
| Synthetic vs. real repo scale | Pilot fixtures are tiny compared to production repos | Explicitly scope pilot conclusions to feasibility/reproducibility, not general superiority |
| Investigator bias in workload selection | Over-representing favorable workloads | Include W02, W04, W09, and W10 specifically as neutral/unfavorable workloads |
| Unavailable AI telemetry | Unverifiable token/tool-call claims | Strictly mark `TELEMETRY_UNAVAILABLE` rather than fabricating |
