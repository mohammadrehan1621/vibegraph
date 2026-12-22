# VibeGraph Phase 5 — Stage 5.1 Formal Bounded Acceptance Record

**Stage:** Phase 5, Stage 5.1 — Scoped Evidence Validity  
**Acceptance Date:** 22 December 2026  
**Founder & Chief Architect:** Mohammad Rehan (Rehan Quant Lab)  
**Branch:** `feat/phase5-stage5.1-scoped-evidence`  
**Qualified Implementation Checkpoint:** `1872ef5ded424debbe7d685fd88929d190f0d488`  
**Annotated Private Acceptance Tag:** `vibegraph-phase5.1-bounded-accepted-v1` (bound to `1872ef5ded424debbe7d685fd88929d190f0d488`)

---

## 1. Status Flags

- `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED`
- `PHASE_5_STAGE_5_1_ACCEPTANCE: ACCEPTED_BOUNDED`
- `SCOPED_EVIDENCE_VALIDITY: ESTABLISHED_BOUNDED`
- `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`
- `actualVerifiedComplete: false`

---

## 2. Preserved Lineage

| Milestone | Checkpoint | Summary |
| :--- | :--- | :--- |
| Phase 4 Consolidated | `31382913e7d82c26d2134ae16e713b477c964f38` | `vibegraph-phase4-bounded-accepted-v1` |
| Public Distribution | `0e0d0c52e7a5a5521d920a5a17e674121146ce45` | `vibegraph-mcp@0.3.1`, plugin `1.2.0`, 59 MCP tools |
| Stage 5.1 Milestone A | `096022fbdf64d7f5f24dd8a7cf96e9a7e04c1064` | Empirical baseline, architectural assessment, frozen criteria `S51-01`–`S51-04` |
| Stage 5.1 Milestone B | `17e96b1be61f55d61c847b9db83292f522040304` | Foundational opt-in scoped evidence validity (`enforcement.ts`), 11/11 scenarios |
| Stage 5.1 Milestone C | `b75a5f56be64b2f0a41afc5b18bfe8877e14367b` | Hardened dependency model, reconciled schema, clean-worktree qualification |
| Stage 5.1 Milestone D | `1872ef5ded424debbe7d685fd88929d190f0d488` | Live stdio MCP `verificationScope` exposure & end-to-end qualification (acceptance candidate) |

---

## 3. Accepted Bounded Capabilities

- Backward-compatible whole-project evidence binding by default (`WHOLE_PROJECT`).
- Explicit opt-in `verificationScope: { inputs: string[] }` on `GateSpec` and MCP `register_task_contract`.
- Deterministic scoped evidence binding (`scopedDigest`) within the supported static local ES/CJS dependency model (`.js`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.jsx`, max 250 files) plus root global config files.
- Evidence preservation across qualified unrelated changes (unrelated docs, untracked files, docs-only commits).
- Evidence invalidation following relevant direct, multilevel transitive dependency, global config, contract/scope revision, and command changes.
- Conservative fallback (`WHOLE_PROJECT_FALLBACK`) for detected unsupported dependency conditions (dynamic `import()`, `import.meta.glob()`, non-literal/template-literal `require()`, `eval()`, `new Function()`, unresolved imports, traversal/symlink escapes, missing/unreadable files, historical receipts without `scopedDigest`).
- Live stdio MCP scoped contract and evidence lifecycle integration (`register_task_contract` → `run_gate_check` → `get_task_state` → `validate_task_completion`).

---

## 4. Retained Limitations & Review Basis

- Preserves all declared assumptions and unsupported guarantees from `STAGE_5_1_MD_BOUNDARIES_AND_RECONCILIATION.md`.
- Does **not** claim universal dependency completeness, runtime dependency discovery (`fs.readFileSync`, dynamic paths), execution-environment integrity (env vars, Node.js binary version), TypeScript `paths` alias resolution, nested sub-package manifest auto-discovery, exhaustive cross-platform qualification, OS-enforced isolation, or scientific superiority.
- **Independent review basis:** Independent review verified archive integrity and inspected targeted source and qualification evidence, but did **not** independently reproduce the complete execution campaign.
