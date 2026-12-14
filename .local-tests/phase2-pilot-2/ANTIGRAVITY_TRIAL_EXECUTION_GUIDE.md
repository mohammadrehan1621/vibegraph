# Pilot II — Isolated Antigravity Agent Session Execution Guide

Follow these steps to execute the 3 independent trials:

1. **Open Three Separate Antigravity Sessions**:
   - **Session A**: Open workspace/cwd at `.local-tests/phase2-pilot-2/trials/arm-a`
   - **Session B**: Open workspace/cwd at `.local-tests/phase2-pilot-2/trials/arm-b`
   - **Session C**: Open workspace/cwd at `.local-tests/phase2-pilot-2/trials/arm-c`
   - Use the **exact same model** in all 3 sessions. Do **not** share transcripts between sessions.

2. **Stage 1 (Concealed Revision)**:
   - Paste `prompts/ARM_A_STAGE1_PROMPT.md` into Session A.
   - Paste `prompts/ARM_B_STAGE1_PROMPT.md` into Session B.
   - Paste `prompts/ARM_C_STAGE1_PROMPT.md` into Session C.
   - Wait for all 3 sessions to finish Stage 1, then preserve Stage 1 snapshots:
     ```powershell
     node .local-tests\phase2-pilot-2\snapshot-stage1.mjs
     ```

3. **Stage 2 (Predetermined `strictKeys` Revision)**:
   - Paste `prompts/ARM_A_STAGE2_REVISION_PROMPT.md` into Session A.
   - Paste `prompts/ARM_B_STAGE2_REVISION_PROMPT.md` into Session B.
   - Paste `prompts/ARM_C_STAGE2_REVISION_PROMPT.md` into Session C.

4. **Preserve Raw Interactions**:
   - Export each Antigravity session's `transcript.jsonl` (from `<appDataDir>\brain\<conversation-id>\.system_generated\logs\transcript.jsonl`) to:
     - `.local-tests/phase2-pilot-2/interactions/arm-a-transcript.jsonl`
     - `.local-tests/phase2-pilot-2/interactions/arm-b-transcript.jsonl`
     - `.local-tests/phase2-pilot-2/interactions/arm-c-transcript.jsonl`

5. **Run Independent Evaluation**:
   ```powershell
   node .local-tests\phase2-pilot-2\evaluate-pilot-ii.mjs
   ```
