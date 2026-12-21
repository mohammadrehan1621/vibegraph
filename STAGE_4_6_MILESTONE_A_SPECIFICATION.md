# VibeGraph — Phase 4, Stage 4.6: Prospective Recursive Governance
## Milestone A — Architectural Continuity, Empirical Investigation and Specification

**Status:** `AUTHORIZED_FOR_DEVELOPMENT` (Milestone A ONLY)  
**Founder & Chief Architect:** Mohammad Rehan  
**Organization:** Rehan Quant Lab  
**Date:** 2026-12-21  
**Baseline:** `58475914e00d192303f9760c3f23bb369d2ed8dc` (acceptance commit `5e63f64b1ed7822c0ae9baa0aaef0d145e27190d`, tag `vibegraph-phase4.5-bounded-accepted-v1`)  
**MCP Tool Inventory:** `56` tools (preserved)  
**Plugin Runtime Sync:** Verified (`45218614d517225a478e28747a807aad7fd5ca027713c91b43f4c6bcb6af74dd`)  

---

## 1. Roadmap Continuity
- **`docs/phase4/PHASE_4_ARCHITECTURAL_ROADMAP.md`**: Places Stage 4.6 (**Prospective Recursive Governance**) immediately after Stages 4.1–4.5 and immediately before Stage 4.7 (**Integrated Architectural Qualification**).
- **`docs/phase4/PHASE_4_EMPIRICAL_FOUNDATION.md`**: Records Observation C (Stage 3.4 Milestone D), where actual engineering intent concerned reliability-test reporting, whereas the compiled contract used the portfolio website objective and `node --version` gate.
- **`docs/phase4/PHASE_4_CARRIED_FORWARD_OBLIGATIONS.json`**: Carries forward `"Recursive evidence completeness"` and `"Independent clean-extraction functional reproduction"`.

---

## 2. Empirical Baseline Results (`src/governance/test-stage4.6-baseline.mjs`)
Executed under Node.js (exit code `0`) in isolated temporary directories (`governing-reference/` vs. `candidate-workspace/`):
- `nonWebsiteSelfIntentSupported: false` — intent `"Harden VibeGraph recursive governance separation of authority"` was rejected with `Fail-closed compilation rejected: BLOCKED_CONTRADICTION (UNRESOLVED_BLOCKING_CONTRADICTION)`. This empirically explains the Stage 3.4 Milestone D intent-to-contract mismatch.
- `allowsScriptInsideCandidateWorkspace: true` — `OperationalGovernanceService` accepts `approvedScripts` located inside the governed `candidateWorkspace`, enabling circular self-validation if the candidate modifies its own acceptance script.
- `hasNativeGoverningRefIsolation: false` — no native boundary separates the read-only governing reference root from the mutable candidate workspace root.
- `hasCandidateSourceHashBinding: false` — neither contract compilation nor completion binds a specific candidate source digest / Git commit SHA.
- `allFivePoliciesEnabledAndAuthAccepted: true` — all five Stage 4.1–4.5 governance policies operate together once a supported objective is used.

---

## 3. Recursive Governance Trust Model
Explicitly distinguish seven concepts:
1. **Self-description**: Representing VibeGraph's own architecture, intent, and requirements as structured data.
2. **Self-observation**: Collecting execution receipts, hashes, and test results from runs against a candidate build.
3. **Self-verification**: Running deterministic checks against a candidate using scripts and assertions.
4. **Recursive engineering governance**: Using an **immutable, previously accepted governing VibeGraph reference** to govern prospective changes to a **separate candidate VibeGraph workspace** without allowing the candidate to alter the governing reference, its policies, or its acceptance scripts.
5. **Independent verification**: Re-running checks externally against an immutable clean checkout outside the candidate's control.
6. **Independent authorization**: External Ed25519 approval (Stage 4.5) binding project, revision, contract, action, scope, and candidate identity.
7. **Autonomous self-modification** *(explicitly OUT OF SCOPE)*: VibeGraph modifying its own governing rules, acceptance criteria, or authorizations without separate authority.

**Non-Circularity Rule:** A candidate VibeGraph build must never validate, authorize, or redefine the acceptance criteria governing its own promotion.

---

## 4. Proposed Minimal Architecture (John Gall's Law)
Rather than creating a second governance engine or altering the historical Stage 3.1 website compiler:
- Add a focused recursive-governance boundary module (`src/governance/recursive-governance.mjs` in Milestone B) that:
  1. Enforces **strict path separation** between `governingReferenceRoot` and `candidateWorkspaceRoot`, rejecting any `approvedScripts` or state/anchor/checkpoint path located inside `candidateWorkspaceRoot`.
  2. Binds each governed recursive task to an explicit **governing reference identity** (accepted commit/tag) and **candidate source identity** (SHA-256 tree/file manifest or commit SHA) plus non-website engineering intent metadata.
  3. Verifies **regression preservation** (accepted Stage 4.1–4.5 suites remain mandatory before a candidate change is eligible for promotion).
  4. Reuses **`OperationalGovernanceService`** as the single authoritative state owner with all five Stage 4.1–4.5 policies enabled.

---

## 5. Prospective Milestones (B–E)
- **Milestone A (Current):** Architectural continuity, empirical baseline investigation, trust model, and frozen `S46-01`–`S46-04` criteria.
- **Milestone B:** Isolated recursive-governance primitives (`src/governance/recursive-governance.mjs` + unit fixtures for separation of authority, script isolation, candidate binding, and non-circularity).
- **Milestone C:** Integration with `OperationalGovernanceService` and prospective governance of a bounded real change to VibeGraph itself (non-website intent).
- **Milestone D:** Connected HTTP/MCP & UI operational qualification for recursive governance status and clean-worktree verification.
- **Milestone E:** Final qualification, evidence consolidation, and bounded acceptance preparation.

---

## 6. Mandatory Status
- `STAGE_4_1: ACCEPTED_BOUNDED`
- `STAGE_4_2: ACCEPTED_BOUNDED`
- `STAGE_4_3: ACCEPTED_BOUNDED`
- `STAGE_4_4: ACCEPTED_BOUNDED`
- `STAGE_4_5: ACCEPTED_BOUNDED`
- `STAGE_4_6: AUTHORIZED_FOR_DEVELOPMENT`
- `STAGE_4_6_ACCEPTANCE: NOT_ACCEPTED`
- `RECURSIVE_GOVERNANCE: NOT_ESTABLISHED`
- `INDEPENDENT_HUMAN_AUTHORIZATION: NOT_ESTABLISHED`
- `FULL_OPERATIONAL_RESTART_DURABILITY: NOT_ESTABLISHED`
- `RELEASE_AUTHORIZED: false`
- `actualVerifiedComplete: false`
- `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`
