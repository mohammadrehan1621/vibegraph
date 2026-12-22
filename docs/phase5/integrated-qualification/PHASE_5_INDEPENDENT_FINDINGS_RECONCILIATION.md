# Phase 5 — Independent Findings Reconciliation (v1.1)

| Finding | Classification | Evidence / Resolution |
| :--- | :--- | :--- |
| **P5I-IR-001** (Complete regression qualification) | `ADDRESSED_WITH_EXECUTABLE_EVIDENCE` | Executed Phase `4.1`–`4.6` suites (`test-stage4.1-correspondence.mjs` through `test-stage4.6-recursive.mjs`) + `run_s56_md_qualified.mjs` — all `7/7` exited `0`. Logged in `PHASE_5_REGRESSION_EXECUTION_LOG.txt`. |
| **P5I-IR-002** (Actual consolidated qualification register) | `ADDRESSED_WITH_DOCUMENTARY_EVIDENCE` | Original Stage `5.1`–`5.6` acceptance records included verbatim in the v1.1 archive with SHA-256 correspondence recorded in `PHASE_5_QUALIFICATION_TEXT_CORRESPONDENCE.json`. |
| **P5I-IR-003** (Minimum integrated functional lifecycle) | `RETAINED_DOCUMENTED_LIMITATION` | Component boundaries captured honestly in `PHASE_5_INTEGRATED_LIFECYCLE_TRACE.json`. Full cross-layer live-MCP lifecycle remains partially qualified without production changes. |
| **P5I-IR-004** (Clean-worktree provenance) | `ADDRESSED_WITH_DOCUMENTARY_EVIDENCE` | Exact HEAD, runtime, OS, and compiled-module SHA-256 hashes recorded in `PHASE_5_CLEAN_WORKTREE_PROVENANCE.txt` (agent-executed, distinguished from independent archive inspection). |
| **P5I-IR-005** (Production preservation) | `ADDRESSED_WITH_EXECUTABLE_EVIDENCE` | Expanded `git diff --name-status` across source, manifests, lockfiles, `tsconfig.json`, plugin, and deployment config → `0` changed paths, exit code `0`. |
| **P5I-IR-006** (Architectural correspondence) | `ADDRESSED_WITH_DOCUMENTARY_EVIDENCE` | Updated census distinguishes live modules, standalone advisory components, research-only fixtures, and unestablished boundaries. |
| **P5I-IR-007** (Reproducible evidence) | `ADDRESSED_WITH_EXECUTABLE_EVIDENCE` | Reproduction steps, actual logs, original acceptance docs, compiled modules, and `SHA256SUMS.txt` packaged in v1.1 archive. |
