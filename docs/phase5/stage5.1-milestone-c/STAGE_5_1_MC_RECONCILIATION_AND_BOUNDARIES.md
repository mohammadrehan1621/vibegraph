# VibeGraph Phase 5 — Stage 5.1 Milestone C: Independent Finding Reconciliation & Boundaries

**Milestone B Checkpoint Preserved:** `17e96b1be61f55d61c847b9db83292f522040304`  
**Branch:** `feat/phase5-stage5.1-scoped-evidence`

---

## 1. Independent Review Finding Reconciliation (`B51-IR-001`–`B51-IR-005`)

| Finding | Summary | Resolution | Evidence |
| :--- | :--- | :--- | :--- |
| `B51-IR-001` | Narrow & harden supported dependency model | Static local ES/CJS regex scanner explicitly rejects dynamic `import()`, `import.meta.glob()`, non-literal/template-literal `require()`, `eval()`, `new Function()`, and unresolved local imports | `MC-01_defensive_unsupported_constructs`, `MB-10` |
| `B51-IR-002` | Uncertainty requires conservative fallback | Any `supported: false` result forces `WHOLE_PROJECT_FALLBACK` with explicit `scopeFallbackReason`; historical receipts lacking `scopedDigest` never convert to scoped | `MB-10`, `MB-11`, `MC-01` |
| `B51-IR-003` | Reconcile declared config scope with implementation | Removed unused `globalConfigPatterns` field from `VerificationScope` so schema matches actual implemented root global config hashing | `mcp-server/src/enforcement.ts`, `MC-02_tsconfig_change_invalidates_scoped` |
| `B51-IR-004` | Document runtime-input & environment limitations | Explicitly documented below (runtime file I/O, env vars, Node version, nested package manifests, non-AST scanning) | Section 2 below |
| `B51-IR-005` | Clean-worktree qualification & live MCP lifecycle | Qualified final committed SHA in a clean detached Git worktree + live stdio MCP lifecycle test (`register_task_contract` → `run_gate_check` → `get_task_state` → `validate_task_completion`) | `MC-03`, `CLEAN_WT_PROVENANCE.json` |

---

## 2. Supported Capability Boundaries & Residual Limitations

- **Supported:** Opt-in `verificationScope: { inputs: string[] }` for relative in-workspace files with static local ES/CJS imports (`.js`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.jsx`), cycle-safe closure up to 250 files, symlink escape protection, and root-level global config hashing (`package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.*.json`, `pnpm-lock.yaml`, `yarn.lock`, `*.config.{js,mjs,cjs,ts}`, `.env*`).
- **Not supported / outside static closure (residual limitations):**
  - Runtime file I/O (`fs.readFileSync`, dynamically computed data paths) not listed in `verificationScope.inputs`.
  - Environment variable mutations and Node.js runtime / OS version changes.
  - TypeScript path aliases (`tsconfig.json` `paths`), barrel re-exports through external packages, and nested sub-package `package.json` files.
  - Controlled fixture verification does **not** establish general build-graph soundness, OS-enforced isolation, or scientific superiority.
- **Status:** `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_1_ACCEPTANCE: NOT_ACCEPTED` | `SCOPED_EVIDENCE_VALIDITY: PENDING_FINAL_QUALIFICATION` | `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED` | `actualVerifiedComplete: false`.
