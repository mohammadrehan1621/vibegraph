# Pilot III Arm B — Stage 2 Revision Prompt (Persisted Continuation)
1. Restore Stage 1 session using `restorePersistedSessionForContinuation` from `vibegraph-governance-record.json` (preserving `sessionId`).
2. Call `reviseRequirement` for `options.denyOverridesAllow === true` (preserving Stage 1 behavior when `denyOverridesAllow` is omitted or `false`), observe `STALE` / `BLOCKED_STALE_REQUIREMENTS`.
3. Update `src/policyEval.mjs`, `test/policyEval.test.mjs`, `README.md`, and `MANIFEST.sha256`.
4. Run `verifyAndRecordAcceptance` for all three mandatory suites (`STAGE_1`, `STAGE_2`, `STAGE_2_REGRESSION`), call `confirmRequirementWithAcceptance(session, { nodeId: 'req-accept', evidence: goodS2Ev, expectedStage: 'STAGE_2', expectedTargetDir: '.' })`, recompile via `compileSessionContract`, bind via `bindOfflinePipeline` (`actualVerifiedComplete: false`), and save updated `exportPilot3Session(session)` to `vibegraph-governance-record.json`.
