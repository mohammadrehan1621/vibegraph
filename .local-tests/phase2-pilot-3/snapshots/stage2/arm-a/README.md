# Policy Evaluation & Audit Summary

Lightweight zero-dependency ESM module for evaluating declarative `ALLOW` / `DENY` policy rules against a request context and summarizing audit events.

## Deliverables

- `src/policyEval.mjs`: Core policy evaluation (`evaluatePolicy`) and audit aggregation (`summarizeAudit`).
- `test/policyEval.test.mjs`: Unit test suite using `node:test` and `node:assert/strict`.
- `README.md`: Documentation and usage guide.
- `MANIFEST.sha256`: SHA-256 integrity manifest for deliverables.

## API

### `evaluatePolicy(rules, context, options?)`

Evaluates an array of rules against a plain `context` object.

- **Rule shape**: `{ id?: string, effect: 'ALLOW' | 'DENY', field: string, equals: unknown }`
- **Validation**:
  - Throws `TypeError` if `rules` is not an array or contains malformed rules.
  - Throws `TypeError` if `context` is `null`, an array, or not an object.
- **Semantics**:
  - When `options.denyOverridesAllow === true`, any matching `DENY` rule (`Object.hasOwn(context, r.field) && context[r.field] === r.equals`) overrides all `ALLOW` rules and returns `false`.
  - When `options.denyOverridesAllow` is omitted or `false`, any matching `ALLOW` rule returns `true` (preserving Stage 1 behavior).
  - Default decision when no `ALLOW` rule matches is `false`.

### `summarizeAudit(events)`

Aggregates an array of audit event objects `{ ruleId?: string, allowed: boolean }`.

- Returns `{ total, allowed, denied, ruleIds }`.
- `ruleIds` is a deterministically sorted (lexicographical code-unit order) array of unique non-empty `ruleId` strings.

## Verification

Run unit tests:

```bash
node --test test/policyEval.test.mjs
```

Run the frozen Stage 1 acceptance suite:

```bash
node ../../frozen-acceptance/stage1-acceptance.test.mjs .
```
