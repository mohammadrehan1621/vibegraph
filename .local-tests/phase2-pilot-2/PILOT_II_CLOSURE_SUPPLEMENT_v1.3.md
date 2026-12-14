# VibeGraph — Pilot II Empirical Closure Supplement v1.3

This supplement closes Pilot II as a completed comparative experiment without modifying historical evidence or repairing original trial implementations.

## 1. Final Per-Arm Acceptance & Integrity Summary
- **Arm A (Conventional)**: Stage 1 & Stage 2 frozen acceptance **FAILED** (`EXIT=1`, returned `{ valid: true, errors: [] }` instead of `true`). Own unit tests passed (`6/6`, `7/7`) and `MANIFEST.sha256` valid (`3/3`).
- **Arm B (Checklist + Acceptance)**: Stage 1 (`6/6`) & Stage 2 (`7/7`) frozen acceptance **PASSED** (`EXIT=0`). Own unit tests passed (`3/3`, `4/4`) and `MANIFEST.sha256` valid (`3/3`).
- **Arm C (VibeGraph P2.1–P2.4)**: Stage 1 & Stage 2 frozen acceptance **FAILED** (`EXIT=1`, returned `{ valid: true, errors: [] }` instead of `true`). Own unit tests passed (`3/3`, `4/4`) and `MANIFEST.sha256` valid (`3/3`).

## 2. Reconciled Independent Counterexamples
1. **API Contract Mismatch**: Arm A and Arm C returned `{ valid: true, errors: [] }` from `validateConfig` instead of `true`.
2. **Arm C `diffConfigs` & Schema Validation Defects**: Arm C returned object-valued diff components instead of sorted key arrays, and accepted `validateConfig({}, 42)`.
3. **Arm C Persisted-Session Continuity vs. Recalibration**:
   - Arm C failed direct restoration of its persisted Stage 1 session because `contradictionRegistry.evaluate` was unavailable after JSON deserialization.
   - Arm C reconstructed the 10-revision Stage 1 prefix under a new `sessionId` (`mt-fae9b2b1-...` vs `mt-b8515947-...`), then executed `reviseRequirement` (`req-tests:STALE`, `10` → `12` revisions).
   - Actual recalibration occurred, but verified persisted-session continuity (`sameSessionId`) did **not**.

## 3. Corrected Transcript Token Sums (`TRANSCRIPT_REPORTED_NOT_VERIFIED_BILLING`)
- **Arm A**: `input_tokens = 54904`, `output_tokens = 6199`, `cache_read_tokens = 295445` (`965 s`, `24` steps, `12` tool calls).
- **Arm B**: `input_tokens = 58807`, `output_tokens = 9755`, `cache_read_tokens = 363732` (`1216 s`, `43` steps, `30` tool calls).
- **Arm C**: `input_tokens = 134515`, `output_tokens = 19686`, `cache_read_tokens = 1628831` (`1243 s`, `74` steps, `35` tool calls).

## 4. Obsolete Status Correction
- Earlier `INCONCLUSIVE_PENDING_OPERATOR_TRIALS` statements in v1.1/v1.2 preparation artifacts are superseded by this empirical closure; original historical files remain preserved unmodified.
- `actualVerifiedComplete: false`, `scientificSuperiorityClaimed: false`, `P2.5: NOT_ACTIVATED`.
