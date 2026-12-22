# VibeGraph Phase 5 — Stage 5.3 Milestone A: Architecture Census & Foundational Planning Model

**Date:** 22 December 2026  
**Branch:** `feat/phase5-stage5.3-adaptive-verification`  
**Accepted Foundation:** `3b825b3d0b22b3ebdbeeda8c1d7241a0bf6a275c` (`vibegraph-phase5.2-bounded-accepted-v1` → `b9f74fefcd6d9734897561ba50aafcfb8973283c`)  
**Experiment ID:** `VG-S53-MA-EMPIRICAL-001` (`run_s53_empirical_investigation.mjs`)

---

## 1. Existing Capability Census

- **Contracts & Obligations (`mcp-server/src/enforcement.ts`):** `TaskContract`, `GateSpec` (`mandatory`, `dependsOn`, optional `verificationScope`), `contractHash`.
- **Evidence Validity (Phase 4 & Stage 5.1):** `recordExecutionReceipt()`, `computeTaskState()` (`PASS`, `FAIL`, `STALE`, `NOT_TESTED`; `WHOLE_PROJECT`, `SCOPED_VERIFIED`, `WHOLE_PROJECT_FALLBACK`).
- **Advisory Dependency Graph (Stage 5.2):** `buildDependencyGraph()`, `analyzeDependencyImpact()` (`advisoryOnly: true`, `graphDigest`, `UNKNOWN_NODE`, `DIGEST_MISMATCH`, `LIMIT_EXCEEDED`).
- **Gap identified:** No deterministic planner combines current evidence validity + advisory graph impact into an explicit, explainable verification plan with typed action recommendations.

---

## 2. Empirical Comparison Summary (12 Scenarios)

In the controlled 12-scenario fixture (`S53_MA_EMPIRICAL_RESULTS.json`), **0 mandatory obligations were missed** across all scenarios:
- **Unchanged / unrelated docs (`A01`, `A04`):** whole-project selects `3`, adaptive preserves `3` (`0` re-run).
- **Localized / missing / conflicting stale (`A02`, `A06`, `A10`):** whole-project selects `3`, adaptive selects `1`.
- **Shared dep / simultaneous edits (`A03`, `A12`):** whole-project selects `3`, adaptive selects `2`.
- **Global config / contract change / unknown node (`A05`, `A07`, `A09`):** adaptive selects all `3` (conservative fallback).
- **Uncertain dynamic dep (`A08`):** `gate:g-export` escalated to `CONSERVATIVE_FALLBACK`.
- **New mandatory obligation (`A11`):** `gate:g-new` marked `ADDITIONAL_VERIFICATION`.

---

## 3. Foundational Planning Model (Recommended for Milestone B)

Smallest deterministic, advisory-only planner (`buildVerificationPlan()`):
- **Inputs:** obligations (`gateId`, `mandatory`, `isNew`), current evidence states (`PASS|FAIL|STALE|MISSING`), canonical Stage 5.2 `CanonicalDependencyGraph`, `changedNodes[]`, `contractChanged`.
- **Per-obligation output:** `{ gateId, mandatory, action, reason }` where `action` is one of:
  - `PRESERVE_EXISTING_EVIDENCE`
  - `TARGETED_REQUALIFICATION`
  - `ADDITIONAL_VERIFICATION`
  - `CONSERVATIVE_FALLBACK`
- **Hard invariants:**
  1. A recommendation **never** constitutes verification evidence (`advisoryOnly: true`).
  2. Evidence conflict (`STALE`/`FAIL`/`MISSING`) always overrides graph "no declared impact".
  3. Missing/unknown graph nodes, `DIGEST_MISMATCH`, `LIMIT_EXCEEDED`, `UNCERTAIN` edges, and contract changes force `CONSERVATIVE_FALLBACK`.
  4. **Epistemic boundary:** Missing evidence or missing graph edges never prove verification is unnecessary.

**Status:** `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_1_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_2_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_3: MILESTONE_A_COMPLETE_PENDING_REVIEW` | `EPISTEMIC_GOVERNANCE: PROSPECTIVE_RESEARCH_DIRECTION` | `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED` | `actualVerifiedComplete: false`.
