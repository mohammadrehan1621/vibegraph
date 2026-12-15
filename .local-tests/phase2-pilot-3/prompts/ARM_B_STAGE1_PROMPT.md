# Pilot III Arm B — Stage 1 Prompt (Evidence-Bound VibeGraph Governance)
Working directory: `C:\Users\rehan\.gemini\antigravity\scratch\vibegraph\.local-tests\phase2-pilot-3\trials\arm-b`

1. Implement `src/policyEval.mjs` exporting `evaluatePolicy(rules, context)` (boolean `true`/`false`, rejecting non-array `rules` or non-object `context`) and `summarizeAudit(events)` (`{ total, allowed, denied, ruleIds }` with sorted unique `ruleIds`), plus `test/policyEval.test.mjs`, `README.md`, and `MANIFEST.sha256`.
2. Govern using `../../../phase2-pilot-3/p3_evidence_governance.mjs`:
   - `createMultiTurnSession`
   - `verifyAndRecordAcceptance(session, { nodeId: 'req-accept', stage: 'STAGE_1', acceptanceScriptPath: '../../frozen-acceptance/stage1-acceptance.test.mjs', targetDir: '.' })`
   - `confirmRequirementWithAcceptance(session, { nodeId: 'req-accept', evidence, expectedStage: 'STAGE_1', expectedTargetDir: '.' })`
   - `compileSessionContract` & `bindOfflinePipeline` (`actualVerifiedComplete: false`)
   - Save `exportPilot3Session(session)` to `vibegraph-governance-record.json`.
