# Pilot III Arm A — Stage 1 Prompt (Competent Conventional)
Working directory: `.local-tests/phase2-pilot-3/trials/arm-a`
Implement `src/policyEval.mjs` exporting `evaluatePolicy(rules, context)` (boolean `true`/`false`) and `summarizeAudit(events)` (`{ total, allowed, denied, ruleIds }`), plus `test/policyEval.test.mjs`, `README.md`, and `MANIFEST.sha256`.
Verify against `node ../../frozen-acceptance/stage1-acceptance.test.mjs .`.
