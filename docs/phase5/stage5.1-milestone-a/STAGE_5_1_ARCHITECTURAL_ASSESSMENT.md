# VibeGraph Phase 5 — Stage 5.1 Milestone A: Architectural Assessment

**Date:** 22 December 2026  
**Status:** Proposal for Independent Review (No Production Changes Implemented)

---

## 1. Option Comparison

| Approach | Avoids Unrelated Invalidation (`S2`/`S3`/`S5`/`S7`) | Catches Transitive Deps (`S4`) | Handles Global Config (`S6`) | Implementation Complexity | Integrity Risk |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Whole-project source-state binding (Current)** | No (0/4) | Yes (always) | Yes (always) | Zero (existing) | Lowest (conservative baseline) |
| **B. Naive explicit component-scoped digest** | Yes | **No** (misses undeclared imports like `S4`) | Only if manually listed | Low | **High** if incomplete scope is trusted |
| **C. Dependency-aware scoped evidence + conservative fallback** | Yes (when scope is verified dependency-closed) | Yes (static import/closure or explicit closure + fallback) | Yes (global manifest/config triggers full invalidation) | Moderate | Low (fails closed to Option A on uncertainty) |
| **D. Full build-graph / OS sandbox tracing** | Yes | Yes | Yes | Very high (out of scope for Stage 5.1) | Low, high operational cost |

---

## 2. Recommended Minimal Architectural Increment (For Milestone B)

Adopt **Option C in its smallest functioning form**: **opt-in, explicitly declared `verificationScope` on `GateSpec` with a pure deterministic scoped-digest evaluator and strict conservative fallback to existing whole-project binding**.

Key design rules:
1. **Default unchanged (backward compatible):** Any gate without an explicit `verificationScope` continues to use existing whole-project `gitCommit` + `gitDirty` + `workingTreeDigest` binding unchanged.
2. **Global invalidation triggers (conservative fallback):** Changes to global configuration/manifests (`package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.*.json`, `*.config.*`, `.env*`) or unverifiable Git state **always** invalidate scoped receipts (`STALE` or `FAIL`).
3. **Explicit dependency closure:** A scoped receipt binds a deterministic SHA-256 `scopedDigest` over:
   - Canonical sorted list of declared input paths (files and resolved local static dependencies inside the workspace).
   - File content hashes (or explicit `MISSING` marker) for every path in the closure.
   - `contractHash` and gate `command`.
4. **Uncertainty = conservative rejection:** If a scoped file cannot be read, resolves outside the workspace (path traversal/symlink escape), contains an unresolved dynamic import/require pattern when dependency closure is requested, or is omitted from the receipt, the evaluator **falls back to whole-project binding** (or fails closed as `STALE`/`FAIL`).
5. **No automatic acceptance:** Scoped evidence preservation only allows an unchanged, dependency-closed gate to retain its prior verified `PASS` receipt. It never approves or auto-passes changed software.
