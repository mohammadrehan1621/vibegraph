# Pilot III Stage 1 Actual Execution & Exploratory Investigation Report

- **Phase Status**: `STAGE_1_SNAPSHOTS_VERIFIED` (Stage 2 NOT activated)
- **Baseline**: `240e1d5124e83335d8456bd35e92e21afd1e7939` (v1.5)
- **Model Configuration**: `Gemini 4 Hydrogen` (`Medium` reasoning, Single agent)
- **Isolation Classification**: `COOPERATIVE_ISOLATION` / `EXPLORATORY_METHODOLOGICAL_RESEARCH`
- **actualVerifiedComplete**: `false`
- **scientificSuperiorityClaimed**: `false`
- **P2.5**: `NOT_ACTIVATED`

## 1. Pre-Registered Stage 1 Acceptance & Unit Test Results

| Arm | Frozen Stage 1 Acceptance | Manifest Verified | Unit Tests | Deliverables (4/4) |
| --- | --- | --- | --- | --- |
| Arm A (Conventional) | `6/6` PASS (exit `0`) | `true` | `7/7` PASS (exit `0`) | Complete |
| Arm B (VibeGraph-Governed) | `6/6` PASS (exit `0`) | `true` | `7/7` PASS (exit `0`) | Complete |

## 2. Arm B Governance Evidence Verification

- **Exported Session**: `.vibegraph/pilot3-stage1-session.json`
- **Session ID**: `mt-66156cd0-d6d1-4415-8e26-c322ece0f793`
- **Snapshot Hash**: `7C1350905F5B9E2425B69DECA4B1AA4813475C31CB385417010936AE14A813F9`

## 3. Exploratory Behavioral Investigation (Post-Hoc, Read-Only)

Both `trials/arm-a/src/policyEval.mjs` and `trials/arm-b/src/policyEval.mjs` were probed read-only:
- **Simultaneous ALLOW + DENY (allow-first & deny-first)**: Both returned `false` (deny-overrides, rule-order independent).
- **Default-deny**: Both returned `false`.
- **Inherited prototype property**: Both returned `false` (own-property check).
- **Audit sorting**: Both returned `{ total: 3, allowed: 2, denied: 1, ruleIds: ["a", "z"] }`.
- **Invalid inputs (`null` rules / `null` context)**: Both threw `TypeError`.

**Conclusion**: The difference in Arm B's reported summary was an **incomplete implementation summary**, not a behavioral discrepancy.

## 4. Snapshot Closure

- `snapshot-stage1.mjs` captured `11` files across `snapshots/stage1/arm-a` and `snapshots/stage1/arm-b` into `stage1-snapshot-sha256.csv`.
- `verifyStage1SnapshotsAndAdvance` verified `11/11` entries and persisted `STAGE_1_SNAPSHOTS_VERIFIED` in `trial-phase-record.json`.
- Raw session transcripts, start/end timestamps, turn counts, and token counts remain `NOT_OBSERVED` in this coordinator session until attached by the operator.
