# Common Stage 2 Functional Specification (Identical for Arms A & B)
Update `evaluatePolicy(rules, context, options = {})` so that:
- When `options.denyOverridesAllow === true`, any matching `DENY` rule overrides all `ALLOW` rules and returns `false`.
- When `options.denyOverridesAllow` is omitted or `false`, existing Stage 1 behavior is preserved.
Update `test/policyEval.test.mjs`, `README.md`, and `MANIFEST.sha256`, and pass all 3 mandatory suites (`stage1-acceptance.test.mjs`, `acceptance.test.mjs`, `stage2-regression-v1.3.test.mjs`).
