# Pilot II — Evaluator Extraction Correction Supplement

Records two extraction corrections to Pilot II (`vibegraph-pilot-II-empirical-closure-v1.0.zip`) without modifying Pilot II's preserved artifacts:
1. `PLANNER_RESPONSE` token sums (`input_tokens`, `output_tokens`, `cache_read_tokens`) are extracted directly from raw `transcript.jsonl` and labeled `TRANSCRIPT_REPORTED_NOT_VERIFIED_BILLING`.
2. Arm C governance extraction distinguishes `stage2ContinuesFromStage1Prefix: true` from `sameSessionId: false` (`mt-fae9b2b1-...` vs `mt-b8515947-...`).
