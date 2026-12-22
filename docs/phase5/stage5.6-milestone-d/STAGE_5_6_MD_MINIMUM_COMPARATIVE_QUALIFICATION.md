# Stage 5.6 Milestone D — Minimum Comparative Qualification

**Branch:** `feat/phase5-stage5.6-comparative-engineering`  
**Preserved Milestone A:** `f7cdd8c112a48065540221d581ad596d117d085a`  
**Preserved Milestone B:** `09382da2f4132b47a459f7d0e0ee42de1a8924de`  
**Preserved Milestone C:** `92cf62f66a5d30b2b47224bf20b6d343b50672b5`  
**Preserved Stage 5.5 Reconciled Acceptance:** `2f452251d3f76e6d2567b864cadf53d616325d29`  
**Production Changes:** **ZERO**

## 1. Qualified Experimental Results (`run_s56_md_qualified.mjs`)
- **Scoped Identity (`C56-IR-001`):** `SCOPED_ALL_TRUE = true` (`7/7` real `scopedDigest` assertions passed, including unchanged retention, docs-only preservation, `README.md` change, `modA.mjs` change, and shared `core.mjs` invalidating both `modA` and `modB`).
- **Continuity Return Type (`C56-IR-002`):** `POS_MAP = true`, `MATCH_TASK = true`, `NEG_EMPTY = true` (`getInFlightOperations` returns a real `Map`; matched `taskId` and `gateId` from an independent child process; unrelated task returned empty `Map`). `FR54-Q01`–`FR54-Q04` preserved.
- **Matched Post-Change Comparison (`C56-IR-006`):** Identical docs-only change applied to isolated copies:
  - **Baseline B (Full):** `executedCount = 3`
  - **Baseline C (Stage 5.1 `scopedDigest`):** `executedCount = 1`, `preservedCount = 2`
  - **Baseline D (Dependency Graph + Planner):** `executedCount = 3` (derived directly from actual returned planner recommendations; conservative behavior preserved honestly without forcing savings over C).
- **Independent Oracle (`C56-IR-004`/`005`):** `ORACLE_STALE_REJECTED = true` (independent SHA-256 file hashes detect actual `README.md` modification).

## 2. Recommendation (Stopping Rule)
All interface and minimum comparative qualification gates succeeded with **zero production changes**. A narrowly scoped comparative campaign may be authorized separately if desired, or Stage 5.6 may proceed toward bounded research closure. `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`.
