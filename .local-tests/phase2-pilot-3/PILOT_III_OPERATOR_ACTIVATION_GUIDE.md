# Pilot III — Operator Activation Guide

1. **Open Two Isolated Antigravity Sessions** (identical model & thinking config):
   - **Arm A**: `C:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-a`
   - **Arm B**: `C:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-b`
2. **Stage 1** (do not expose Stage 2 prompts or `acceptance.test.mjs`):
   - Paste `prompts/ARM_A_STAGE1_PROMPT.md` into Arm A; `prompts/ARM_B_STAGE1_PROMPT.md` into Arm B.
3. **Preserve Stage 1 Snapshots** (non-overwriting):
   ```powershell
   node .local-tests\phase2-pilot-3\snapshot-stage1.mjs
   ```
4. **Stage 2**:
   - Paste `prompts/ARM_A_STAGE2_REVISION_PROMPT.md` into Arm A; `prompts/ARM_B_STAGE2_REVISION_PROMPT.md` into Arm B.
5. **Collect Raw Transcripts** to `interactions/arm-a-transcript.jsonl` and `interactions/arm-b-transcript.jsonl`.
