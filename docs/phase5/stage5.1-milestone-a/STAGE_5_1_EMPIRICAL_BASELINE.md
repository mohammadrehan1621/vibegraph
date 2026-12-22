# VibeGraph Phase 5 — Stage 5.1 Milestone A: Empirical Baseline Report

**Experiment ID:** `VG-S51-MA-EMPIRICAL-001`  
**Research Case Reference:** `VG-RESEARCH-SCOPED-DIGEST` (FolderSync context)  
**Date:** 22 December 2026  
**Accepted Phase 4 Baseline:** `31382913e7d82c26d2134ae16e713b477c964f38` (`vibegraph-phase4-bounded-accepted-v1`)  
**Public Distribution Checkpoint:** `0e0d0c52e7a5a5521d920a5a17e674121146ce45` (`vibegraph-mcp@0.3.1`, plugin `1.2.0`, 59 MCP tools)  
**Module Under Test:** `mcp-server/dist/enforcement.js` (`src/enforcement.ts`)

---

## 1. Recovery of Research Case (`VG-RESEARCH-SCOPED-DIGEST`)

During repository search on the VibeGraph workspace, no committed standalone dossier file named `VG-RESEARCH-SCOPED-DIGEST` was present inside tracked source; `RQL FolderSync` appears in the workspace catalog (`public/llms-full.txt`). Per Milestone A boundaries, **FolderSync and all sibling repositories were left untouched**.

The underlying engineering problem is directly observable in `mcp-server/src/enforcement.ts`:
- `getGitState(projectDir)` computes a **whole-project** snapshot consisting of `gitCommit`, `gitDirty`, and `workingTreeDigest` (SHA-256 over `git status --porcelain -uall`, `git diff HEAD`, and every untracked file outside `.vibegraph`).
- `computeTaskState(projectDir, taskId)` marks any gate receipt `STALE` if **any** of `gitCommit`, `gitDirty`, or `workingTreeDigest` differs from the receipt's recorded values (`src/enforcement.ts`, lines 324–327).

**Key framing:** This whole-project invalidation behavior is **conservative by design** (not a security defect). It guarantees that no change anywhere in the repository can silently escape re-verification, at the cost of invalidating receipts when unrelated files change.

---

## 2. Isolated Empirical Results (`run_s51_baseline.mjs`)

Raw machine-readable output: `EMPIRICAL_BASELINE_RESULTS.json` (`node v26.7.0`).

| Scenario | Mutation Applied | Before | After Gate | After Task | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `S0_baseline_no_change` | None | `PASS` | `PASS` | `VERIFIED_COMPLETE` | Expected valid preservation |
| `S1_relevant_source_change` | Edit `src/core/sync.mjs` | `PASS` | `STALE` | `INCOMPLETE` | **Legitimate invalidation** |
| `S2_unrelated_docs_change` | Edit `docs/NOTES.md` | `PASS` | `STALE` | `INCOMPLETE` | Unnecessary requalification (whole-project binding) |
| `S3_unrelated_ui_asset_change` | Edit `ui/banner.txt` | `PASS` | `STALE` | `INCOMPLETE` | Unnecessary requalification (whole-project binding) |
| `S4_shared_transitive_dependency_change` | Edit `src/shared/hash.mjs` (imported by `src/core/sync.mjs`) | `PASS` | `STALE` | `INCOMPLETE` | **Legitimate invalidation** (counterexample to naive path-prefix scoping) |
| `S5_unrelated_untracked_file` | Add `scratch/temp.log` | `PASS` | `STALE` | `INCOMPLETE` | Unnecessary requalification (whole-project porcelain status) |
| `S6_global_manifest_change` | Edit `package.json` | `PASS` | `STALE` | `INCOMPLETE` | **Legitimate invalidation** (global dependency/config uncertainty) |
| `S7_commit_touching_only_docs` | Commit change to `docs/NOTES.md` | `PASS` | `STALE` | `INCOMPLETE` | Unnecessary requalification (`gitCommit` changed, `workingTreeDigest` unchanged) |

---

## 3. Empirical Conclusions & Counterexample

1. **Whole-project binding is sound for invalidation:** Every relevant mutation (`S1`, `S4`, `S6`) is correctly caught as `STALE` → `INCOMPLETE`.
2. **Unnecessary requalification is real and reproducible:** Mutations strictly outside the gate's functional boundary (`S2`, `S3`, `S5`, `S7`) all invalidate the receipt solely because `gitCommit`, `gitDirty`, or whole-project `workingTreeDigest` changed.
3. **Counterexample to naive component scoping (`S4`):** If a gate covering `src/core/sync.mjs` declared only `src/core/`, editing `src/shared/hash.mjs` would **falsely preserve `PASS`** while changing the actual runtime behavior of `sync()`.
4. **Evidence preservation ≠ acceptance of changed software:** Even if a scoped receipt remains `PASS` for an unchanged component, any gate whose scope includes modified files or uncertain/global dependencies must remain `STALE` until re-executed.
