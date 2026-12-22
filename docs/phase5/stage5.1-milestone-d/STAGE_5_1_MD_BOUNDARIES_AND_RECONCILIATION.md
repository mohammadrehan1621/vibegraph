# VibeGraph Phase 5 — Stage 5.1 Milestone D: Reconciled Capability Boundaries

**Milestone C Checkpoint Preserved:** `b75a5f56be64b2f0a41afc5b18bfe8877e14367b`  
**Branch:** `feat/phase5-stage5.1-scoped-evidence`

---

## 1. Finding Reconciliation

- **`C51-IR-001` (Live scoped MCP lifecycle):** Discovered that `register_task_contract` Zod schema in `mcp-server/src/index.ts` omitted optional `verificationScope`, which would silently strip it over stdio MCP. Added `verificationScope: z.object({ inputs: z.array(z.string()).min(1) }).optional()` and qualified end-to-end live stdio MCP registration, execution, unrelated-change preservation, level-3 transitive invalidation, and dynamic-import fallback in `test_stage5.1_md_live_scoped.mjs`.
- **`C51-IR-002` (Enforceable capability boundaries):** Reconciled below, explicitly separating verified guarantees, declared assumptions, fallback triggers, and unsupported guarantees.

## 2. Explicit Contract Matrix

| Category | Exact Scope |
| :--- | :--- |
| **Automatically Verified** | Receipt SHA-256 tamper check; workspace canonical binding; `contractHash` (including `verificationScope`); command match; static local ES/CJS import closure hashes (`.js/.mjs/.cjs/.ts/.tsx/.jsx`, max 250 files); root global config hashes (`package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.*.json`, `pnpm-lock.yaml`, `yarn.lock`, `*.config.*`, `.env*`); symlink/traversal rejection. |
| **Declared Assumptions** | Caller lists all non-source runtime data files in `verificationScope.inputs` if the gate reads them dynamically. |
| **Conservative Fallback (`WHOLE_PROJECT_FALLBACK`)** | Dynamic `import()`, `import.meta.glob()`, non-literal/template-literal `require()`, `eval()`, `new Function()`, unresolved local imports, missing/unreadable files, absolute/traversal/symlink-escape paths, >250-file closure, or historical receipts lacking `scopedDigest`. |
| **Unsupported Guarantees** | No runtime file-I/O tracing, no env-var or Node.js binary version hashing, no TypeScript `paths` alias resolution, no nested sub-package manifest auto-discovery, no OS-enforced isolation, no general build graph (Stage 5.2 not initiated). |

**Status:** `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED` | `PHASE_5_STAGE_5_1_ACCEPTANCE: NOT_ACCEPTED` | `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED` | `actualVerifiedComplete: false`.
