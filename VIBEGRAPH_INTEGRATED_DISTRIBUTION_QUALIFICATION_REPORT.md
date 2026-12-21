# VibeGraph — Integrated Distribution & Release Qualification Report (Milestone A)

**Institution:** Rehan Quant Lab (RQL) | **Founder:** Mohammad Rehan | **Date:** 21 December 2026  
**Accepted Phase 4 Baseline:** `31382913e7d82c26d2134ae16e713b477c964f38` (`vibegraph-phase4-bounded-accepted-v1`)  
**Qualified Implementation Checkpoint:** `dedd0036a8d2138fd7ff6ab3c1bfa1156220a6aa`  
**Public `origin/master`:** Unchanged (`0916c3605b49a11d6d745cde9b8d9fcd28d42d16`)  

---

## 1. Current Observed vs. Proposed Coordinated Versions
| Surface | Current Observed Version | Key Discrepancy Found | Recommended Next Version |
|---|---|---|---|
| **npm `vibegraph-mcp` (live registry)** | `0.2.1` (`latest`) | Still advertises `"28 MCP tools"` on npmjs.org | **`0.3.0`** (minor: 31 new backward-compatible governance tools, 28 → 59) |
| **Local `mcp-server/package.json`** | `0.2.1` | Description updated (`59`), version not bumped | **`0.3.0`** |
| **Internal `McpServer` (`mcp-server/src/index.ts:135`)** | `0.1.0` | Hardcoded stale version string | **`0.3.0`** |
| **Antigravity Plugin (`plugin/plugin.json`)** | `1.1.0` | 8 agents, 1 rule, 28 skills; runtime synced (`f33c27d8...`) | **`1.2.0`** |
| **Web App / Intent Studio (`package.json`)** | `0.1.0` | 6 pages (`Home`, `Studio`, `Docs`, `Evidence`, `Governance`, `Legal`) | **`0.2.0`** |

## 2. Runtime & Artifact Identity
- `mcp-server/dist/index.js` SHA-256: `f33c27d893add8baead18173587b0e5f286e2211ebbe00e6fa677fa7e1c1cdf2`
- `plugin/runtime/dist/index.js` SHA-256: `f33c27d893add8baead18173587b0e5f286e2211ebbe00e6fa677fa7e1c1cdf2` (`SYNC_MATCH=True`)
- Plugin contents verified: `plugin.json` (`1.1.0`), `mcp_config.json` (`${PLUGIN_ROOT}/runtime/dist/index.js`), `hooks.json` (6 lifecycle hooks), `28` skills, `8` agents, `1` rule.
- Registered MCP tool count: **`59`** (`server.tool(...)` entries in `mcp-server/src/index.ts`).

## 3. Release Blockers Identified (Before Public Release Authorization)
1. **Internal MCP version drift:** `mcp-server/src/index.ts:135` reports `'0.1.0'` instead of `'0.3.0'`.
2. **Missing `.npmignore` / `files` field:** `npm pack --dry-run` warns `No .npmignore file found, using .gitignore for file exclusion`. Add an explicit `"files"` allowlist in `mcp-server/package.json` before publishing.
3. **CI workflow (`publish-mcp.yml`) compatibility:** Triggers only on `refs/heads/master` and runs legacy `scripts/test_distribution_parity.mjs` (built for the historical 28-tool baseline). Update parity gate to validate all 59 tools while preserving the 28-tool baseline list.
4. **Website / Docs updates:** Update `HomePage.tsx`, `DocsPage.tsx`, `StudioPage.tsx`, and `EvidencePage.tsx` to reflect 59 tools, Phase 4 bounded governance capabilities, and explicit residual limitations (no unrestricted security or scientific superiority claims).
5. **Plugin skill coverage:** Verify whether any new Phase 4 governance skills are needed alongside the existing `28` skills in `plugin/skills/`.
6. **Clean-tarball `npx` verification:** Execute in CI prior to `npm publish` via trusted publishing (`id-token: write`, Node 24, `npm >= 11.15.0`).

## 4. Recommended Coordinated Release Sequence (Requires Separate Authorization)
1. Resolve blockers 1–3 on a dedicated release branch and bump versions (`vibegraph-mcp@0.3.0`, plugin `1.2.0`, web `0.2.0`).
2. Qualify local tarball via clean `npm install` + `npx --no-install vibegraph-mcp` + 59-tool parity check.
3. Update website copy & docs preserving existing visual design and explicit Phase 4 bounded-guarantee wording.
4. Upon separate founder release authorization, merge to `origin/master`, trigger `publish-mcp.yml` (npm OIDC trusted publishing), package plugin `1.2.0`, and deploy `https://vibegraph.rehanquantlab.com`.

## 5. Mandatory Status
- `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED`
- `INTEGRATED_ARCHITECTURAL_QUALIFICATION: ESTABLISHED_BOUNDED`
- `FOUNDATIONAL_ARCHITECTURAL_EXPANSION: PAUSED`
- `PHASE_5: NOT_AUTHORIZED`
- `DISTRIBUTION_PREPARATION: AUTHORIZED`
- `PUBLICATION: NOT_AUTHORIZED`
- `RELEASE_AUTHORIZED: false`
- `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`
- `actualVerifiedComplete: false`
