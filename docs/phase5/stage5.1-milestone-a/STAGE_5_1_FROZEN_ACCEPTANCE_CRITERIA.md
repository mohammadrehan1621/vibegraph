# VibeGraph Phase 5 — Stage 5.1: Frozen Acceptance Criteria (Proposed)

**Frozen After Baseline Experiment:** `VG-S51-MA-EMPIRICAL-001`  
**Status:** Proposed for Milestone B entry upon independent review.  
**Rule:** Do not silently alter these criteria during implementation.

---

## `S51-01` — Backward-Compatible Default Integrity
- Gates **without** an explicit `verificationScope` must retain exact Phase 4 whole-project `gitCommit` + `gitDirty` + `workingTreeDigest` binding.
- All existing Phase 4 and `enforcement.ts` regression suites must pass without weakened assertions.

## `S51-02` — Legitimate Scoped Preservation on Unrelated Changes
- When a gate declares an explicit, dependency-closed `verificationScope` (e.g., covering `src/core/sync.mjs` and its imported `src/shared/hash.mjs`), changes strictly outside that scope (unrelated docs `S2`, unrelated UI assets `S3`, unrelated untracked files `S5`, docs-only commits `S7`) preserve the gate's `PASS` receipt with `scopeMode: "SCOPED_VERIFIED"`.

## `S51-03` — Mandatory Invalidation on Relevant & Transitive Changes
- Any change to a file directly inside the gate's declared `verificationScope` (`S1`) or any transitive local dependency in its resolved closure (`S4`) **must** invalidate the receipt to `STALE`.
- Receipt tampering, workspace mismatch, `contractHash` mismatch, or command mismatch continue to be rejected identically to Phase 4.

## `S51-04` — Conservative Fallback on Uncertainty & Global Config
- Changes to global manifests/configs (`package.json`, `package-lock.json`, `tsconfig.json`, `*.config.*`, etc. — `S6`), unreadable files, path-traversal/out-of-workspace paths, missing `scopedDigest`, or unresolved dependency uncertainty **must** conservatively fall back to whole-project binding (`STALE` on any repo change) or fail closed (`FAIL`).
- Scoped evidence preservation never implies automatic acceptance of changed components outside the verified scope.
