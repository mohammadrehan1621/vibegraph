# Pilot III Controlled Comparative Execution Protocol

- **Baseline**: Pilot III Operational Readiness Closure v1.5 (`240e1d5124e83335d8456bd35e92e21afd1e7939`)
- **Archive SHA-256**: `de9ad83cbbf5a5bdd0bd30f1055ad832f3307676c2aad83ebe8d69baf8930082`
- **Status**: `AWAITING_OPERATOR_AUTHORIZATION`
- **actualVerifiedComplete**: `false`
- **scientificSuperiorityClaimed**: `false`
- **P2.5**: `NOT_ACTIVATED`

## 1. Trial Execution Order (Frozen Before Observation)

1. **Pre-Flight**: Record exact model identity and reasoning configuration in `FROZEN_EXECUTION_CONFIG.json` before launching any session.
2. **Arm A — Stage 1**: Launch fresh, independent Antigravity session in `trials/arm-a` with `packets/ARM_A_STAGE_1.md` and `packets/COMMON_STAGE_1_SPEC.md`.
3. **Arm B — Stage 1**: Launch fresh, independent Antigravity session in `trials/arm-b` with `packets/ARM_B_STAGE_1.md` and `packets/COMMON_STAGE_1_SPEC.md`.
4. **Stage 1 Snapshot & Gate**: Capture Stage 1 snapshots and `stage1-snapshot-sha256.csv`, record Stage 1 acceptance outcomes (preserving any failures without repair), and run `verifyStage1SnapshotsAndAdvance`.
5. **Stage 2 Activation**: Run `activateStage2` (reverifies both Stage 1 snapshot inventories immediately before release).
6. **Arm A — Stage 2**: Continue Arm A session (or launch fresh Stage 2 session in `trials/arm-a` per operator log) with `packets/ARM_A_STAGE_2.md` and `packets/COMMON_STAGE_2_SPEC.md`.
7. **Arm B — Stage 2**: Continue Arm B session with `packets/ARM_B_STAGE_2.md` and `packets/COMMON_STAGE_2_SPEC.md`.
8. **Final Evaluation & Transcript Collection**: Run `evaluate-pilot-iii.mjs`, export raw Antigravity transcripts, and populate `PILOT_III_METRIC_REGISTRY.csv`.

## 2. Operator Safeguards & Stopping Conditions

- **No Premature Disclosure**: Do not expose Stage 2 requirements, `COMMON_STAGE_2_SPEC.md`, or Stage 2 acceptance suites before `activateStage2` succeeds.
- **No Silent Repair**: Preserve failed Stage 1 or Stage 2 implementations and governance records as-is. Do not edit arm code after freezing.
- **Execution Limits**: Maximum `$0.00` additional paid expenditure; stop immediately if an arm exceeds operator-set turn/time budget or attempts cross-arm access.
- **Unavailable Metrics**: Record any unobservable metric as `NOT_OBSERVED`. Distinguish quantitative measurements from qualitative observations.
