# VibeGraph — Comparative Engineering Utility (Phase 7, Stage 7.2)

## Isolated Disposable Workflow Observations
1. **ANOMESHDB (state-integrity & recovery evidence):**
   - When `snapshot.json` was silently mutated (`records: 1024 → 999` while keeping `integrity: "ok"`), the ordinary naive invariant check still exited `0`.
   - VibeGraph's `evaluateScopedEvidence()` detected the changed `scopedDigest` (`detectedSilentMutation = true`), and `beginVerificationOperation()` / `getInFlightOperations()` recorded valid `Map` visibility.
2. **RQLSecurity (security-invariant & artifact-integrity):**
   - Weakening `policy.json` (`allowUnsigned: true`) was caught by **both** ordinary invariant checking (`exit 1`) and VibeGraph `evaluateScopedEvidence()` (`detectedTamperByDigest = true`).

## Balanced Practical Conclusion
- Where tests already assert the exact violated invariant (`RQLSecurity` case), ordinary verification is sufficient and lower overhead.
- Where tests only check coarse invariants (`ANOMESHDB` case), VibeGraph's `scopedDigest` adds meaningful protection against silent state drift.
- VibeGraph is **not** required for every check; selective adoption is recommended.
