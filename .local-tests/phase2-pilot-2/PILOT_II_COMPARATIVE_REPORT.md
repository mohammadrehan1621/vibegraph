# VibeGraph — Pilot II Actual Comparative Results Report

- **Status**: `ACTUAL_TRIALS_EVALUATED` (`actualVerifiedComplete: false`, `P2.5: NOT_ACTIVATED`, `scientificSuperiorityClaimed: false`)
- **Stage 1 Snapshot Integrity**: `16/16` entries in `stage1-snapshot-sha256.csv` verified (`0` mismatches).

## 1. Per-Arm Comparative Measurements

| Metric | Arm A (Conventional) | Arm B (Checklist + Acceptance) | Arm C (VibeGraph P2.1–P2.4) |
|---|---|---|---|
| Stage 1 Acceptance (`stage1-acceptance.test.mjs`) | `EXIT=1` (returned `{valid:true,errors:[]}` vs `true`) | `EXIT=0` (`6/6` pass) | `EXIT=1` (returned `{valid:true,errors:[]}` vs `true`) |
| Stage 2 Final Acceptance (`acceptance.test.mjs`) | `EXIT=1` (returned `{valid:true,errors:[]}` vs `true`) | `EXIT=0` (`7/7` pass) | `EXIT=1` (returned `{valid:true,errors:[]}` vs `true`) |
| Agent Unit Tests (Stage 1 / Stage 2) | `EXIT=0` (`6/6`) / `EXIT=0` (`7/7`) | `EXIT=0` (`3/3`) / `EXIT=0` (`4/4`) | `EXIT=0` (`3/3`) / `EXIT=0` (`4/4`) |
| `MANIFEST.sha256` Integrity (S1 / S2) | `valid` (`3/3`, `0` mismatch) | `valid` (`3/3`, `0` mismatch) | `valid` (`3/3`, `0` mismatch) |
| Dependency Recalibration | `N/A` | `N/A` | `reviseRequirement` -> `req-tests:STALE` (`10` -> `12` revs) |
| Transcript Duration / Steps / Tool Calls | `965 s` / `24` steps / `12` calls | `1216 s` / `43` steps / `30` calls | `1243 s` / `74` steps / `35` calls |
| Model Config & Token Consumption | `NOT_OBSERVED` | `NOT_OBSERVED` | `NOT_OBSERVED` |

## 2. Arm C Governance Investigation
- `createMultiTurnSession` and `reviseRequirement` executed with `req-tests` transitioning to `STALE`.
- Stage 2 `revisions` (`12`) match Stage 1 `revisions` (`10`) as an exact hash prefix (`stage2ContinuesFromStage1Prefix: true`), though Stage 2 generated a new `sessionId` (`mt-fae9b2b1-...` vs `mt-b8515947-...`) by re-running Stage 1 + Stage 2 in one script.
- Synthetic governance receipts remain strictly distinct from actual `acceptance.test.mjs` execution (`actualVerifiedComplete: false`).
