# VibeGraph Release Notes — `v0.3.1` (Documentation & Distribution Consistency Patch)

**Institution:** Rehan Quant Lab (RQL) | **Date:** 21 December 2026 | **Status:** Release Candidate (Pending Independent Review)

## Summary
Patch release reconciling all published documentation, tool inventories, version-pinned examples, and automated publication checks with the live **59-tool** `vibegraph-mcp` architecture while preserving the qualified Zod `4.6.7` security fix (`GHSA-mrhx-c7xc-m3w5` resolved) and existing `@modelcontextprotocol/sdk@1.32.2`.

## Changes
- **Documentation Reconciliation (`mcp-server/README.md`, `README.md`, `src/pages/DocsPage.tsx`):**
  - Updated MCP tool inventory from stale `28` / `9` counts to all **59 registered tools** (`28` canonical CW/ACW baseline + `31` Phase 4 `vg_gov_*` governance tools) with accurate descriptions extracted directly from the live stdio server.
  - Updated installation commands and version-pinned `npx` MCP configuration examples to `vibegraph-mcp@0.3.1`.
  - Replaced stale `ADVANCED_GOVERNANCE_DEFERRED` notes with accurate bounded Phase 4 capabilities (Stages 4.1–4.7) and explicit residual limitations.
  - Removed hardcoded local Windows path and outdated `wrangler pages deploy` command from root `README.md` (website deploys via Cloudflare Workers `npx wrangler deploy`).
- **Version Alignment:**
  - `vibegraph-mcp`: `0.3.0` → **`0.3.1`** (package, lockfiles, internal `McpServer`, `plugin/runtime`, and `tool-inventory.json`)
  - Antigravity Plugin manifest: **`1.2.0`** (unchanged)
  - Web App / Intent Studio: **`0.2.0`** (unchanged)
- **Automated Documentation Consistency Gate:**
  - Added `scripts/test_docs_consistency.mjs` verifying the exact packaged `package/README.md` inside the release tarball alongside root `README.md` and `src/pages/DocsPage.tsx` for version parity, all 59 live tool names, and absence of stale references.
  - Wired into `.github/workflows/publish-mcp.yml` before OIDC staging.
- **Preserved:**
  - Qualified Zod `^4.6.6` (`4.6.7` deduped) security fix and production `npm audit --omit=dev --audit-level=high` gate (`0` vulnerabilities).
  - Historical releases and workflow records unchanged.

## Explicit Bounded Guarantees & Limitations
- Phase 4 capabilities are `ACCEPTED_BOUNDED` within the connected HTTP/MCP operating mode.
- Does **not** establish genuine independent human authorization, OS-enforced isolation, full machine power-loss restart durability, universal semantic correctness, autonomous self-modification, scientific superiority, or unrestricted security.
