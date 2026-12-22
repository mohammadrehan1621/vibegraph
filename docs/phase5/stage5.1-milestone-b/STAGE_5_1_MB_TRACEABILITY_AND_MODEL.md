# VibeGraph Phase 5 — Stage 5.1 Milestone B: Traceability, Dependency Model & Residual Limitations

**Branch:** `feat/phase5-stage5.1-scoped-evidence`  
**Parent Checkpoint:** `096022fbdf64d7f5f24dd8a7cf96e9a7e04c1064` (Milestone A)  
**Modified Production File:** `mcp-server/src/enforcement.ts` (minimal opt-in mechanism only)

---

## 1. Requirement Traceability Matrix

| Criterion / Obligation | Implementation | Fixture Evidence | Observed Result |
| :--- | :--- | :--- | :--- |
| `S51-01` Backward-compatible default | Gates without `verificationScope` retain exact Phase 4 whole-project `gitCommit` + `gitDirty` + `workingTreeDigest` binding | `MB-01_default_whole_project_invalidates_docs` + 8 accepted regression suites | PASS (`WHOLE_PROJECT` default, 8/8 regressions exit 0) |
| `S51-02` Legitimate scoped preservation | Opt-in `verificationScope` binds `scopedDigest` over dependency closure + root global configs | `MB-02`, `MB-03`, `MB-04` | PASS (`SCOPED_VERIFIED` preserved on unrelated docs, untracked files, docs-only commits) |
| `S51-03` Relevant & transitive invalidation | Static local import closure traversal hashes every direct & transitive local file | `MB-05` (direct), `MB-06` (level-2), `MB-07` (level-3) | PASS (all invalidate to `STALE`) |
| `S51-04` Conservative fallback & config/scope | Global manifests hashed unconditionally; `contractHash` binds `verificationScope`; dynamic imports/traversal/missing inputs return `supported: false` | `MB-08` (`package.json`), `MB-09` (scope revision), `MB-10` (dynamic `import()`), `MB-11` (traversal & missing) | PASS (`STALE` / `WHOLE_PROJECT_FALLBACK` / rejected) |
| `A51-IR-001` Executable functional checks | Fixtures actually execute `node -e "import('./src/core/sync.mjs')..."` | `MB-02`, `MB-05`, `MB-07` | PASS (behavioral preservation and change both confirmed by exit codes) |
| `A51-IR-002` Multilevel local dependencies | 3-level chain: `src/core/sync.mjs` → `src/shared/hash.mjs` → `src/codec/codec.mjs` | `MB-06`, `MB-07` | PASS |
| `A51-IR-003` Supported dependency boundaries | Explicit extension set, workspace confinement, symlink check, max 250-file closure limit, global config list | `evaluateScopedEvidence()` in `mcp-server/src/enforcement.ts` | Documented below |
| `A51-IR-004` Programmatic provenance | Records `gitHead`, `nodeVersion`, `enforcementModuleSha256`, timestamp | `QUALIFICATION_RESULTS.json` | Recorded programmatically |

---

## 2. Supported Dependency Model

- **Supported source extensions:** `.js`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.jsx`.
- **Supported local specifiers:** Static ES `import`/`export ... from './...'` / `'../...'` and literal CommonJS `require('./...')` / `require('../...')`.
- **Resolution candidates:** Exact file, `.mjs`, `.js`, `.cjs`, `.ts`, `.tsx`, `.jsx`, and `index.{js,mjs,ts}` inside workspace root.
- **Root global invalidators included in every `scopedDigest`:** `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.*.json`, `pnpm-lock.yaml`, `yarn.lock`, `*.config.{js,mjs,cjs,ts}`, `.env*`.
- **Conservative fallback triggers (`supported: false` → `WHOLE_PROJECT_FALLBACK`):**
  - Dynamic `import(...)`, non-literal `require(...)`, `eval(`, `new Function(`.
  - Missing declared input, missing/unresolved local import target, unreadable file, non-file input.
  - Absolute path, `..` traversal, or symlink escaping workspace root.
  - Closure exceeding `250` files.
  - Historical whole-project receipts lacking `scopedDigest` / `scopedSupported: true`.

---

## 3. Residual Limitations

- Static regex-based import scanning does **not** perform full AST parsing, TypeScript path-alias resolution, or runtime file-I/O tracing (e.g., `fs.readFileSync` of data files not listed in `verificationScope.inputs`).
- Nested sub-package `package.json` files outside the workspace root are not automatically enumerated as global invalidators.
- Scoped evidence operates within the existing local OS trust boundary (Level A) and does not replace independent human authorization, OS-enforced isolation, or full build-graph tracing.
- `PHASE_5_STAGE_5_1_ACCEPTANCE: NOT_ACCEPTED` | `SCOPED_EVIDENCE_VALIDITY: PENDING_QUALIFICATION` | `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED` | `actualVerifiedComplete: false`.
