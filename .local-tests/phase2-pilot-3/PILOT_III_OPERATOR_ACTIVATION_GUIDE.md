# Pilot III — Operator Activation Guide (v1.5)

1. **Initialize Persistent Trial-Phase Record** (`trial-phase-record.json`) with exact model & thinking config.
2. **Stage 1** (release only `packets/ARM_A_STAGE_1.md` and `packets/ARM_B_STAGE_1.md`, both sharing `packets/COMMON_STAGE_1_SPEC.md`):
   - Arm A: `C:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-a`
   - Arm B: `C:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-b`
3. **Snapshot & Verify Stage 1** (before releasing Stage 2):
   ```powershell
   node .local-tests\phase2-pilot-3\snapshot-stage1.mjs
   ```
   Call `verifyStage1SnapshotsAndAdvance(record, baseDir)` then `activateStage2(record, baseDir)`.
4. **Stage 2**: Release `packets/ARM_A_STAGE_2.md` and `packets/ARM_B_STAGE_2.md` (sharing `packets/COMMON_STAGE_2_SPEC.md`).
5. **Collect Transcripts & Evaluate**: Save `interactions/arm-{a,b}-transcript.jsonl`, run `runFinalEvaluation(record, baseDir)`, and record unavailable metrics as `NOT_OBSERVED`.
