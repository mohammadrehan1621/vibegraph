# VibeGraph Phase 5 — Stage 5.2 Milestone A: Architecture Census, Comparison & Foundational Model

**Date:** 22 December 2026  
**Branch:** `feat/phase5-stage5.2-dependency-graph`  
**Accepted Foundation:** `2b1e41e075e182dc3e55b49475a66c172848b343` (tag `vibegraph-phase5.1-bounded-accepted-v1` → `1872ef5ded424debbe7d685fd88929d190f0d488`)  
**Experiment ID:** `VG-S52-MA-EMPIRICAL-001` (`run_s52_empirical_investigation.mjs`)

---

## 1. Existing Architecture & Dependency Census

| Layer | Existing Mechanism | Explicit Relationships | Implicit / Unrepresented |
| :--- | :--- | :--- | :--- |
| **Pipeline & Nodes** | `src/data/nodeCatalog.ts`, CW/ACW presets (`hexagon`, `atelier`) | Ordered steps, CW→ACW pairing | No mapping to actual source files or requirements |
| **Contracts & Gates** | `mcp-server/src/enforcement.ts` (`TaskContract`, `GateSpec`) | `gate.dependsOn`, `contract.mandatoryRequirements`, optional `verificationScope.inputs` | No typed `requirement → gate` or `shared_module → multiple_gates` reverse index |
| **Scoped Evidence (Stage 5.1)** | `evaluateScopedEvidence()` | Per-gate forward static local import closure + root global configs | Evaluates each gate independently; no cross-gate impact explanation path |
| **Phase 4 Governance** | `src/governance/operational-service.mjs` | Semantic correspondence (4.1), verification coverage (4.2), authenticated state (4.3), trusted recovery (4.4), independent authority (4.5), recursive governance (4.6) | No unified lightweight query answering "which gates & requirements are impacted by file X and why?" |

---

## 2. Candidate Model Comparison (Empirical Findings)

Executed on an isolated 16-node, 16-edge fixture (`EMPIRICAL_GRAPH_RESULTS.json`):

| Criterion | Stage 5.1 Per-Gate Scoped Digest | In-Memory Typed Dependency Graph (Prototype) | External Graph DB |
| :--- | :--- | :--- | :--- |
| **Change propagation (`codec.mjs` → `g-sync`, `g-export`)** | Detects both after scanning each gate separately | Directly yields both gates + both requirements (`REQ-EXPORT`, `REQ-SYNC`) in one reverse BFS | Same, with heavy infra cost |
| **Explainability (dependency path)** | Returns `scopedDigest` mismatch only | Returns explicit path (e.g., `codec.mjs → hash.mjs → export.mjs → g-export`) | Same |
| **Cycle safety (`a.mjs ↔ b.mjs`)** | Visited-set terminates | Visited-set terminates and sets `cycleDetected: true` | Same |
| **Uncertainty handling (`dynamic-loader`)** | Falls back to `WHOLE_PROJECT_FALLBACK` | Marks impacted gates `REQUALIFY_CONSERVATIVE` | Same |
| **Infra footprint** | Zero | Zero (pure Node.js in-memory JSON) | Unjustified external dependency |

**Recommendation (smallest meaningful Milestone B increment):** Introduce a pure, deterministic, **in-memory** JSON-serializable Engineering Dependency Graph module (`src/governance/dependency-graph.mjs` or `mcp-server/src/dependency-graph.ts`) with typed nodes/edges, cycle-safe reverse-BFS impact analysis, explicit `CERTAIN` vs `UNCERTAIN` edge tagging, and conservative fallback. **Do not** add an external graph database or modify existing Phase 4 / Stage 5.1 gates.

---

## 3. Prospective Research Direction — Epistemic Governance

Registered per founder direction (not implemented, no permanent roadmap slot assigned):
- **Objective:** Investigate explicit distinctions between **supported knowledge**, **contradicted claims**, **unknown conditions**, **inconclusive investigations**, **unverifiable claims**, **stale evidence**, and **non-applicable obligations**.
- **Core invariant:** Distinguish epistemic conclusions from engineering acceptance decisions; **absence of evidence must not automatically establish either truth or falsehood**.
- **Cross-programme note:** `RQLSecurity` will investigate its corresponding assurance and security knowledge model independently.

---

## 4. Residual Limitations & Unresolved Questions

- Static prototype does not yet build graphs automatically from live `TaskContract` + `evaluateScopedEvidence()` output.
- Runtime file I/O, environment variables, and cross-repo dependencies remain outside static graph scope.
- `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_1_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_2: MILESTONE_A_COMPLETE_PENDING_REVIEW` | `EPISTEMIC_GOVERNANCE: PROSPECTIVE_RESEARCH_DIRECTION` | `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED` | `actualVerifiedComplete: false`.
