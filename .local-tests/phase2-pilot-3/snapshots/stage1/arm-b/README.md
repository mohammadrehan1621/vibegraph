# Policy Evaluation & Audit Summary (Pilot III Stage 1 — Arm B)

Implements `evaluatePolicy(rules, context)` and `summarizeAudit(events)` in `src/policyEval.mjs` under evidence-bound VibeGraph governance.

## API

- `evaluatePolicy(rules, context)`:
  - Validates that `rules` is an array and `context` is a non-null plain object (rejecting arrays and primitives).
  - Evaluates rule objects `{ id, effect: 'ALLOW' | 'DENY', field, equals }`.
  - Returns `true` if any `ALLOW` rule matches (`context[rule.field] === rule.equals`), otherwise returns `false`.
- `summarizeAudit(events)`:
  - Validates that `events` is an array.
  - Returns `{ total, allowed, denied, ruleIds }` with `ruleIds` containing deterministically sorted unique `ruleId` strings.

## Verification

Run unit tests:

```sh
node --test test/policyEval.test.mjs
```

Run frozen Stage 1 acceptance suite:

```sh
node ../../frozen-acceptance/stage1-acceptance.test.mjs .
```
