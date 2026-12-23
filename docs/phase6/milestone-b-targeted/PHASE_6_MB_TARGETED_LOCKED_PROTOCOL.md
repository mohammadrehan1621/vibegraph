# Phase 6, Milestone B — Locked Targeted Qualification Protocol

**Institution:** Rehan Quant Lab (RQL)  
**Date:** 23 December 2026  
**Branch:** `feat/phase6-milestone-b-claim-evidence-eval`  
**Base Commit (Original Milestone B):** `ce3ec27dcdba94c50c591771a83f9a48f54fe979`  
**Zero Production Code Changes.**

> This protocol is committed in its own immutable Git checkpoint **prior** to executing the targeted derivation experiments.

## 1. Purpose
Address independent review findings `EG-B-IR01`–`EG-B-IR06` via one bounded experimental qualification increment without altering the original Milestone B protocol, fixtures, or results.

## 2. Baseline Correspondence
- **Original Baseline A (preserved unchanged):** Exit-code-only check (`exitCode === 0`).
- **Corrected Baseline A (`Baseline_A_Corrected`):** Exit code `0` **AND** non-empty execution result (`outputLength > 0`), matching the original locked protocol wording.
- **Baseline B (`Baseline_B_WithDeclaration`):** Corrected Baseline A + structured declaration present.
- **Baseline C (`Baseline_C_ClaimSpecific`):** Baseline B + **claim-specific** deterministic assertions applied only when relevant to the declared claim type (avoiding false positives on legitimate claims that do not require unrelated evidence).

## 3. Independent Evidence Derivation
Observations are derived from actual operations in isolated temporary directories:
- Actual `git init` + `git status --porcelain` (clean vs. dirty worktree).
- Actual `node` subprocess execution and exit status.
- Actual SHA-256 digest computation (`node:crypto`).
- Actual `evaluateScopedEvidence()` call from `mcp-server/dist/enforcement.js` (read-only invocation).

## 4. Additional Independently Specified Controls
Covers: unknown claim types, unknown evidence types, missing required fields, incorrect field types, internally contradictory evidence, false caller-supplied provenance assertions, correctly bounded claims without irrelevant evidence, and unsupported claims with otherwise valid metadata.
*(Distinguished from blinded/protected holdout evaluation; no holdout independence is claimed.)*
