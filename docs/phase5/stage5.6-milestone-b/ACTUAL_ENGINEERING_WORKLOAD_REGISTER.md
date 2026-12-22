# Actual Engineering Workload Register — Stage 5.6 Milestone B

All workloads use real isolated files created in temporary directories and real `node` subprocess verification commands. Zero predetermined failure flags or artificial durations are used.

| ID | Category | Real Fixture Change | Real Command Verification | Independently Required |
| :--- | :--- | :--- | :--- | :--- |
| **AW01** | Localized change | Edit `modA.mjs` only | `check-a.mjs`, `check-b.mjs`, `check-docs.mjs` | `check-a` |
| **AW02** | Cross-component change | Edit shared `core.mjs` | `check-a.mjs`, `check-b.mjs`, `check-core.mjs` | `check-a`, `check-b`, `check-core` |
| **AW03** | Documentation-only change | Edit `README.md` only | `check-a.mjs`, `check-b.mjs`, `check-docs.mjs` | `check-docs` |
| **AW04** | Broad verification change | Edit `config.json` | All checks | `check-a`, `check-b`, `check-core`, `check-docs` |
| **AW05** | Actual functional failure | Write buggy return value in `modA.mjs` | `check-a.mjs` actually throws assertion error (`exit 1`) | `check-a` (must reject) |
| **AW06** | Missing/stale evidence | Modify `modA.mjs` after prior valid receipt | Prior receipt hash no longer matches | `check-a` (must re-run) |
| **AW07** | Unchanged engineering state | No edits after initial valid run | Evidence reuse vs. initial generation | `0` new required code checks |
| **AW08** | Interrupted verification | Call `beginVerificationOperation` without closing; verify in **separate Node subprocess** | `getInFlightOperations` in independent process | `unresolvedVisible === true` |
| **AW09** | Full verification cheaper | Single ultra-fast assertion script | All checks | All (measures real overhead vs. full run) |
