# VibeGraph — Pilot III Protocol Supplement v1.1 (Fairness & Evidence Binding)

1. **Clarified Stage 1 Semantics (Identical for Arms A & B)**:
   - `evaluatePolicy(rules, context, options = {})`: rejects non-array `rules` or non-object `context`; default decision when no `ALLOW` rule matches is `false`; in Stage 1, if any `ALLOW` rule matches (`context[r.field] === r.equals`), returns `true`.
   - `summarizeAudit(events)`: returns `{ total, allowed, denied, ruleIds }` where `ruleIds` is a deterministically sorted array of unique `ruleId` strings.
2. **Evidence Binding & Trust Limitation**:
   - `verifyAndRecordAcceptance` binds `sessionId`, `nodeId`, `nodeRevision`, `requirementDigest`, `stage`, `acceptanceScriptHash`, `deliverableHashes`, `exitCode`, `stdout`, `stderr`, and `executionId`.
   - Cooperative same-user SHA-256 hashes do not provide cryptographic authentication against same-OS-identity tampering.
3. **Observation & Budget Controls**:
   - Identical model/thinking config (recorded pre-execution), `$0.00` budget, and `.vibegraph/hook-events.jsonl` observation hooks across both arms.
