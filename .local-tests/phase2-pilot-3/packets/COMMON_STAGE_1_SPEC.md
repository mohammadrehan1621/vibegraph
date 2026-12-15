# Common Stage 1 Functional Specification (Identical for Arms A & B)
Implement `src/policyEval.mjs` exporting:
1. `evaluatePolicy(rules, context)`:
   - Reject non-array `rules` or non-object `context` (including `null` or arrays).
   - Evaluate `{ id, effect: 'ALLOW' | 'DENY', field, equals }`; default decision when no `ALLOW` rule matches is `false`; if any `ALLOW` rule matches (`context[r.field] === r.equals`), return `true`.
2. `summarizeAudit(events)`:
   - Return `{ total, allowed, denied, ruleIds }` where `ruleIds` is a deterministically sorted array of unique `ruleId` strings.
3. Deliver `src/policyEval.mjs`, `test/policyEval.test.mjs`, `README.md`, and `MANIFEST.sha256`.
