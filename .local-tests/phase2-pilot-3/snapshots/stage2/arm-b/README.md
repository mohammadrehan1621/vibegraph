# Policy Evaluation & Audit Summary (Pilot III Stage 2 — Arm B)

Implements `evaluatePolicy(rules, context, options = {})` and `summarizeAudit(events)` in `src/policyEval.mjs` under evidence-bound VibeGraph governance.

## API

- `evaluatePolicy(rules, context, options = {})`:
  - Validates that `rules` is an array and `context` is a non-null plain object (rejecting arrays and primitives).
  - Evaluates rule objects `{ id, effect: 'ALLOW' | 'DENY', field, equals }`.
  - When `options.denyOverridesAllow === true`, any matching `DENY` rule overrides all `ALLOW` rules and returns `false`.
  - When `options.denyOverridesAllow` is omitted or `false`, preserves Stage 1 behavior: returns `true` if any `ALLOW` rule matches (`context[rule.field] === rule.equals`), otherwise returns `false`.
- `summarizeAudit(events)`:
  - Validates that `events` is an array.
  - Returns `{ total, allowed, denied, ruleIds }` with `ruleIds` containing deterministically sorted unique `ruleId` strings.

## Verification

Run unit tests:

```sh
node --test test/policyEval.test.mjs
```

Run frozen Stage 1, Stage 2, and Stage 2 regression acceptance suites:

```sh
node ../../frozen-acceptance/stage1-acceptance.test.mjs .
node ../../frozen-acceptance/acceptance.test.mjs .
node ../../frozen-acceptance/stage2-regression-v1.3.test.mjs .
```
