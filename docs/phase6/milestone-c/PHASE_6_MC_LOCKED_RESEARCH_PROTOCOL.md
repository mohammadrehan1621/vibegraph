# Phase 6, Milestone C — Locked Research Protocol: External Validity Study

**Institution:** Rehan Quant Lab (RQL)  
**Date:** 23 December 2026  
**Branch:** `feat/phase6-milestone-c-external-validity`  
**Base Commit (Milestone B Acceptance):** `4a5bd836353cab4e13515e3f2b94270985ebeff1`  
**Zero Production Code Changes. Zero Sibling Repository Modifications.**

> This protocol is committed in its own immutable Git checkpoint **before** executing observations.

## 1. Hypotheses & Competing Explanations
- **H1 (Practical Incremental Value):** Lightweight claim-specific evidence assertions (Method B) catch real unsupported/mismatched engineering declarations on genuine repository artifacts that existing verification checks alone (Method A) miss, with low false-positive burden.
- **H0 (Null / Competing Explanation):** Existing verification + ordinary human/independent review (Method A) already suffices, or Method B adds disproportionate maintenance/false-positive burden on real artifacts.

## 2. Case Selection Criteria & Scope
- Use **authorized, read-only** real artifacts from the VibeGraph repository (`package.json`, `mcp-server/package.json`, `docs/phase5/`, `docs/phase6/`).
- Sibling repositories (`ANOMESHDB`, `RQLSecurity`, commercial desktop apps) are **not accessed or modified** in this run; that external-repo gap is explicitly recorded as a limitation rather than manufacturing cases.

## 3. Comparative Methods
- **Method A:** Existing verification checks (`exitCode === 0` / file existence / basic JSON parse).
- **Method B:** Method A + lightweight claim-specific assertions (schema validity, version/count correspondence, clean-tree check where claimed, hash match against recorded manifest).

## 4. Stopping Rule
One bounded observational pass on real repository artifacts. Report positive, negative, and inconclusive outcomes equally. No indefinite corrective cycles.
