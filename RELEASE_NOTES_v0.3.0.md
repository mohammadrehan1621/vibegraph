# VibeGraph Release Notes — Coordinated Generation (`vibegraph-mcp@0.3.0` / Plugin `1.2.0` / Web `0.2.0`)

**Institution:** Rehan Quant Lab (RQL) | **Date:** 21 December 2026 | **Status:** Release Candidate (Not Yet Published)

## Highlights
- **59 MCP Tools (`28` baseline + `31` `vg_gov_*` Phase 4 governance tools):** Adds authoritative governance operations across Semantic Governance Integrity (4.1), Verification Coverage (4.2), Authenticated State (4.3), Trusted Recovery (4.4), Independent Authority (4.5), Prospective Recursive Governance (4.6), and Integrated Architectural Qualification (4.7).
- **Coordinated Version Alignment:**
  - `vibegraph-mcp`: `0.2.1` → **`0.3.0`** (with explicit `"files": ["dist", "reporting"]` allowlist — 12 clean files, `43.6 kB`)
  - Internal `McpServer`: `0.1.0` → **`0.3.0`**
  - Antigravity Plugin: `1.1.0` → **`1.2.0`** (`28` skills, `8` agents, `1` rule, `6` lifecycle hooks)
  - Web App / Intent Studio: `0.1.0` → **`0.2.0`**
- **Distribution CI Hardening:** `.github/workflows/publish-mcp.yml` updated to verify 59-tool parity between the clean-installed tarball and the packaged plugin runtime while retaining OIDC trusted publishing.

## Explicit Bounded Guarantees & Limitations
- Phase 4 capabilities are `ACCEPTED_BOUNDED` within the connected HTTP/MCP operating mode.
- Does **not** establish genuine independent human authorization, OS-enforced isolation, full machine power-loss restart durability, autonomous self-modification, scientific superiority, or unrestricted security.
- Full release authorization remains separate from this release candidate.
