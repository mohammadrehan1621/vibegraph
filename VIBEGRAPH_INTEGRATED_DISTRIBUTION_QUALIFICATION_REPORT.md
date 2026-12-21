# VibeGraph — Integrated Distribution Milestone A Candidate Qualification Report

**Institution:** Rehan Quant Lab (RQL) | **Founder:** Mohammad Rehan | **Date:** 21 December 2026  
**Accepted Phase 4 Baseline:** `31382913e7d82c26d2134ae16e713b477c964f38` (`vibegraph-phase4-bounded-accepted-v1`)  
**Qualified Implementation Checkpoint:** `dedd0036a8d2138fd7ff6ab3c1bfa1156220a6aa`  
**Public `origin/master`:** Unchanged (`0916c3605b49a11d6d745cde9b8d9fcd28d42d16`)  

## 1. Coordinated Candidate Versions (Aligned & Built)
| Surface | Prior Version | Candidate Version | Status |
|---|---|---|---|
| **NPM `vibegraph-mcp` (`mcp-server/package.json`)** | `0.2.1` | **`0.3.0`** | Packed from `mcp-server/` with `"files": ["dist", "reporting"]` allowlist |
| **Internal `McpServer` (`mcp-server/src/index.ts:135`)** | `0.1.0` | **`0.3.0`** | Built & verified over stdio |
| **Antigravity Plugin (`plugin/plugin.json`)** | `1.1.0` | **`1.2.0`** | Runtime synced (`SYNC_MATCH=True`), 59 tools verified over stdio |
| **Web App / Intent Studio (`package.json`)** | `0.1.0` | **`0.2.0`** | Built cleanly (`vite build` + `finalize_dist.mjs`, exit `0`) |

## 2. Installed Plugin Discrepancy Root Cause
- **Installed plugin (`C:\Users\rehan\.gemini\config\plugins\vibegraph\plugin.json`):** Verified still on **`1.1.0`** (older 28-tool generation).
- **Candidate plugin (`plugin/` in repo):** Updated to **`1.2.0`** with `28` skills, `8` agents, `1` rule, `6` lifecycle hooks, and synchronized `plugin/runtime/dist/index.js` exposing all **`59` tools** (`28` baseline + `31` `vg_gov_*`).
- **Recommendation:** Do **not** enable both MCP configurations simultaneously; upon release authorization, replace the installed plugin with `1.2.0` and disable the duplicate standalone MCP entry.

## 3. Clean NPM Tarball & Runtime Qualification
- **Tarball:** `mcp-server/vibegraph-mcp-0.3.0.tgz`
  - **Size:** `43574` bytes
  - **SHA-256:** `ccaa243b74845e0f2ab83bc2f076eab317ccb2848dddbc68bece1bca8798e5a2`
  - **Contents:** Exactly `12` clean files (`LICENSE`, `README.md`, `package.json`, `reporting/vibegraph_pdf.py`, 8 `dist/*.js` files) — zero private archives, evidence, credentials, or test dirs.
- **Runtime SHA-256 (`SYNC_MATCH=True`):** `mcp-server/dist/index.js` & `plugin/runtime/dist/index.js` = `4e26c011579da61eb14d153437652337fa823d8403c1efcd53df86256adaebfe`.
- **Clean-Tarball `npx` + Plugin Parity (`PARITY_EXIT=0`):**
  - `npxVersion`: `"0.3.0"`, `npxToolCount`: `59`
  - `pluginVersion`: `"0.3.0"`, `pluginToolCount`: `59`
  - `exactParity`: `true` (`31` `vg_gov_*` governance tools + `28` baseline tools)

## 4. Remaining Items Before Public Release Authorization
1. Update website copy across `HomePage`, `DocsPage`, `StudioPage`, `EvidencePage` to reflect `59` tools and bounded Phase 4 status (preserving visual identity).
2. Update `.github/workflows/publish-mcp.yml` to run the 59-tool parity check instead of the legacy 28-tool script.
3. Founder authorization required before merging to `origin/master`, publishing `vibegraph-mcp@0.3.0`, updating the installed plugin to `1.2.0`, or deploying the website.

## 5. Mandatory Status
- `PHASE_4_ACCEPTANCE: ACCEPTED_BOUNDED`
- `FOUNDATIONAL_ARCHITECTURAL_EXPANSION: PAUSED`
- `PHASE_5: NOT_AUTHORIZED`
- `DISTRIBUTION_MILESTONE_A_CENSUS: COMPLETED`
- `DISTRIBUTION_MILESTONE_A_QUALIFICATION: AUTHORIZED`
- `PUBLICATION: NOT_AUTHORIZED`
- `RELEASE_AUTHORIZED: false`
- `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`
- `actualVerifiedComplete: false`
