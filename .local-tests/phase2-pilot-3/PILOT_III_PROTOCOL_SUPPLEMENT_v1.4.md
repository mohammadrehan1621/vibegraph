# VibeGraph — Pilot III Protocol Supplement v1.4 (Mandatory Regression Enforcement)

1. **Composite Acceptance Evidence**: `session.acceptanceEvidence[nodeId][stage]` stores append-only execution records by stage (`STAGE_1`, `STAGE_2`, `STAGE_2_REGRESSION`). Earlier failed records are preserved and never overwritten.
2. **Stage 2 Composite Gate**: `confirmRequirementWithAcceptance` and `assessThreeLayerStatus` for `STAGE_2` require passing `STAGE_1`, `STAGE_2`, and `STAGE_2_REGRESSION` records bound to the same `sessionId`, `nodeRevision`, `targetDir`, and identical `deliverableHashes`.
3. **Evaluator**: `evaluate-pilot-iii.mjs` executes all 3 mandatory suites against both arms and marks an arm `passed: true` only when all 3 suites pass.
4. **Stage 1 Snapshot Gate**: Both Stage 1 snapshots and `stage1-snapshot-sha256.csv` must be verified before releasing Stage 2 materials.
