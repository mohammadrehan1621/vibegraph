# VibeGraph — Engineering Complexity Assessment

## Observed Footprint (`VIBEGRAPH_ARCHITECTURAL_CAPABILITY_CENSUS.json`)
- **Compiled MCP runtime modules (`mcp-server/dist/*.js`):** `10`
- **Governance modules (`src/governance/*.mjs`, non-test):** `19`
- **Governance test scripts (`src/governance/test-*.mjs`):** `30`

## Utilization vs. Complexity Observation
- Core task contracts, execution receipts, and scoped evidence evaluation (`mcp-server/dist/enforcement.js`) represent the primary actively utilized path.
- Several governance modules (`recursive-governance.mjs`, advisory dependency graph, adaptive planner) are **implemented and tested**, yet remain **optional, advisory, or research-only** in ordinary workflows.
- No new production subsystem is justified until practical adoption of existing capabilities demonstrates concrete unmet requirements.
