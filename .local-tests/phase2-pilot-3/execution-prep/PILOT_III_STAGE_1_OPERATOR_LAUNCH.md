# Pilot III Stage 1 Operator Launch & Pre-Flight Corrections

- **Baseline**: `240e1d5124e83335d8456bd35e92e21afd1e7939` (v1.5) / `36a59b105e596ff014ae7c05aed808e201046553` (Execution Prep v1.0)
- **Persistent Phase Record**: `.local-tests/phase2-pilot-3/trial-phase-record.json` (initialized at `STAGE_1_ACTIVE`)
- **Isolation Classification**: Cooperative same-OS-identity isolation (exploratory unless run in separate OS accounts/containers).

## Pre-Flight Corrections Applied

1. `trial-phase-record.json` is persisted **before** Stage 1 begins.
2. All subsequent phase transitions **must** use `loadTrialPhaseRecord('.local-tests/phase2-pilot-3/trial-phase-record.json')` rather than `createTrialPhaseRecord()`.
3. Final evaluation **must** use `runFinalEvaluation` from `trial-phase-controller.mjs` with pinned acceptance verification.

## Operator Execution Steps (Two Fresh Independent Antigravity Sessions)

1. **Record Model & Budget**: Update `FROZEN_EXECUTION_CONFIG.json` with exact `modelIdentity`, `reasoningConfiguration`, `turnBudget`, and `timeBudget`.
2. **Launch Arm A (Stage 1)**:
   - Open a **fresh Antigravity session** in `c:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-a` (or an external isolated copy).
   - Provide **only** `packets/ARM_A_STAGE_1.md`, `packets/COMMON_STAGE_1_SPEC.md`, starter files, and Stage 1 acceptance resources.
   - Save the raw conversation transcript when finished.
3. **Launch Arm B (Stage 1)**:
   - Open a **second fresh Antigravity session** with identical model/thinking/budget settings in `c:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-b` (or an external isolated copy).
   - Provide **only** `packets/ARM_B_STAGE_1.md`, `packets/COMMON_STAGE_1_SPEC.md`, starter files, Stage 1 acceptance resources, and VibeGraph governance components.
   - Do **not** disclose Arm A outcomes. Save the raw conversation transcript when finished.
4. **Stage 1 Closure (Stop at `STAGE_1_SNAPSHOTS_VERIFIED`)**:
   ```powershell
   node .local-tests\phase2-pilot-3\snapshot-stage1.mjs
   node -e "
   import { loadTrialPhaseRecord, saveTrialPhaseRecord, verifyStage1SnapshotsAndAdvance } from './.local-tests/phase2-pilot-3/trial-phase-controller.mjs';
   const base = '.local-tests/phase2-pilot-3';
   let rec = loadTrialPhaseRecord(base + '/trial-phase-record.json');
   rec = verifyStage1SnapshotsAndAdvance(rec, base);
   saveTrialPhaseRecord(rec, base + '/trial-phase-record.json');
   console.log(JSON.stringify(rec, null, 2));
   "
   ```
   **Stop here.** Do not run `activateStage2` until explicit Stage 2 authorization.
