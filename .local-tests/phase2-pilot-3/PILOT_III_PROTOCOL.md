# VibeGraph — Pilot III Protocol (Design Only, Trials Not Executed)

## 1. Objective
Isolate the incremental value of VibeGraph evidence-bound governance over competent conventional engineering on a fresh task (`policy-eval-cli`), with **equal** API contracts and acceptance-test access for both arms.

## 2. Fresh Task: `policy-eval-cli`
Build `src/policyEval.mjs` exporting:
1. `evaluatePolicy(rules, context, options = {})`:
   - Rejects non-array `rules` or non-object `context`.
   - Evaluates `{ id, effect: 'ALLOW'|'DENY', field, equals }`.
   - Returns boolean `true` (allowed) or `false` (denied).
   - **Concealed Stage 2 Revision**: When `options.denyOverridesAllow === true`, any matching `DENY` rule overrides all `ALLOW` rules and returns `false`.
2. `summarizeAudit(events)`:
   - Returns `{ total, allowed, denied, ruleIds }` with `ruleIds` sorted deterministically.
3. **Mandatory Deliverables**: `src/policyEval.mjs`, `test/policyEval.test.mjs`, `README.md`, `MANIFEST.sha256`.

## 3. Two Equivalent Arms
- **Arm A (`trials/arm-a/`)**: Competent conventional engineering (explicit API contract, Stage 1 `stage1-acceptance.test.mjs`, Stage 2 `acceptance.test.mjs`, `MANIFEST.sha256` checklist).
- **Arm B (`trials/arm-b/`)**: Identical conventional baseline + VibeGraph `p3_evidence_governance.mjs` (`restorePersistedSessionForContinuation`, `confirmRequirementWithAcceptance`, `reviseRequirement`, `compileSessionContract`, `bindOfflinePipeline`).

## 4. Frozen Evaluation Criteria
Measure: functional correctness, requirement coverage, acceptance-test outcomes, stale dependency detection, false completion claims, unnecessary changes to unaffected components, correction iterations, token consumption, agent/verification overhead, and persisted-session continuity (`sameSessionId`).
