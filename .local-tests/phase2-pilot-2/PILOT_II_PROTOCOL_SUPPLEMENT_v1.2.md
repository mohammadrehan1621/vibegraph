# VibeGraph — Pilot II Protocol Supplement v1.2 (Pre-Trial Execution Correction)

This supplement extends [PILOT_II_PROTOCOL.md](PILOT_II_PROTOCOL.md) and [PILOT_II_PROTOCOL_SUPPLEMENT_v1.1.md](PILOT_II_PROTOCOL_SUPPLEMENT_v1.1.md) without modifying the frozen protocol.

## 1. Stage 1 Concealment & Isolation
- Arm B Stage 1 uses `frozen-acceptance/stage1-acceptance.test.mjs` (no `strictKeys` requirement).
- `frozen-acceptance/acceptance.test.mjs` remains unchanged and is disclosed only in Stage 2.
- Each trial session must be opened strictly in its own isolated directory (`trials/arm-a`, `trials/arm-b`, `trials/arm-c`) without access to other arms, future Stage 2 prompts, or concealed Stage 2 acceptance tests.

## 2. Arm C Engine Path & Dependencies
- Relative to `trials/arm-c/`, the accepted P2.4 engine is located at `../../../phase2-p2.4/p2_4-multiturn-engine.mjs`.
- All required P2.1–P2.4 + Cycle 02 + `mcp-server/tool-inventory.json` dependencies are bundled in `vibegraph-pilot-ii-operator-activation-v1.2.zip`.

## 3. Trial Completion Gate
- `evaluate-pilot-ii.mjs` marks `TRIALS_COMPLETE` **only** when all 3 arms pass `acceptance.test.mjs`, all 3 Stage 1 snapshots (`snapshots/stage1/arm-{a,b,c}/`), all 3 raw transcripts (`interactions/arm-{a,b,c}-transcript.jsonl`), and Arm C's `vibegraph-governance-record.json` are present.
