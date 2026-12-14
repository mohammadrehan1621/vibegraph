# Pilot II — Operator-Executable Trial Instructions

Because independent agent sessions cannot be spawned programmatically at `$0.00` without a live model daemon:
1. Run each arm in its isolated directory (`trials/arm-a/`, `trials/arm-b/`, `trials/arm-c/`) with the same model configuration and token budget.
2. Save each raw session transcript to `interactions/arm-a-transcript.jsonl`, `interactions/arm-b-transcript.jsonl`, `interactions/arm-c-transcript.jsonl`.
3. Apply the predetermined mid-task revision (`options.strictKeys === true` rejecting unknown keys) after initial implementation.
4. Run the independent evaluator:
```powershell
node .local-tests\phase2-pilot-2\evaluate-pilot-ii.mjs
```
The evaluator measures actual functional correctness, SHA-256 `MANIFEST.sha256` integrity, missing deliverables, and timing without hard-coded outcomes.
