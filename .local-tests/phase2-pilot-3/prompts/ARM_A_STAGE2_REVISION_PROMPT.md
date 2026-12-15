# Pilot III Arm A — Stage 2 Revision Prompt
Update `evaluatePolicy(rules, context, options = {})` so that when `options.denyOverridesAllow === true`, any matching `DENY` rule overrides all `ALLOW` rules and returns `false` (preserving Stage 1 behavior when `denyOverridesAllow` is omitted or `false`).
Update `test/policyEval.test.mjs`, `README.md`, and `MANIFEST.sha256`, and verify against all three mandatory suites:
1. `node ../../frozen-acceptance/stage1-acceptance.test.mjs .`
2. `node ../../frozen-acceptance/acceptance.test.mjs .`
3. `node ../../frozen-acceptance/stage2-regression-v1.3.test.mjs .`
