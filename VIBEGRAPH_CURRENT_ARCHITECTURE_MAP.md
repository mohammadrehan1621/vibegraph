# VibeGraph — Current Architecture Map (Census: 21 December 2026)

## 1. Observed Codebase Measurements
- `src/` total files: **70** (`components`: 2, `data`: 2, `engine`: 5, `governance`: 50, `pages`: 6, `utils`: 1)
- `src/governance/` non-test `.mjs` modules: **19** (including `operational-service.mjs`: 780 lines, `independent-authority.mjs`: 406 lines, `trusted-recovery.mjs`: 235 lines, `recursive-governance.mjs`: 185 lines, `unified-core.mjs`: 166 lines, `ui-server.mjs`: 154 lines, `evidence-pipeline.mjs`: 149 lines, `authoritative-core.mjs`: 145 lines, `authenticated-state.mjs`: 133 lines)
- `src/governance/test-*.mjs` scripts: **30**
- `mcp-server/src/index.ts`: **1,548 lines**, **59** registered `server.tool(...)` entries
- **Documentation drift observed:** `mcp-server/package.json` description still states `"exposes 28 MCP tools"` (historical Phase 0/1 text).
- **Root dependencies:** `@xyflow/react`, `jszip`, `lenis`, `lucide-react`, `react`, `react-dom` (dev: `playwright`, `tailwindcss`, `typescript`, `vite`, `vitest`).
- **MCP dependencies:** `@modelcontextprotocol/sdk`, `zod` (zero external crypto/DB dependencies — uses native `node:crypto` & `node:fs`).

## 2. Layered Dependency Architecture
```text
[React GovernancePage (Edge UI)]  \
                                   +--> [ui-server.mjs (HTTP, 154L)] --> [OperationalGovernanceService (780L)]
[MCP Client / Agent (59 tools)]   /                                         |
   (mcp-server/src/index.ts,                                                +-- AuthoritativeGovernanceEngine (145L)
    1548L; synced to                                                        +-- UnifiedGovernanceCore (166L)
    plugin/runtime/dist/index.js)                                           +-- semantic-correspondence.mjs (72L)
                                                                            +-- verification-coverage.mjs (78L)
                                                                            +-- authenticated-state.mjs (133L)
                                                                            +-- trusted-recovery.mjs (235L)
                                                                            +-- independent-authority.mjs (406L)
                                                                            +-- recursive-governance.mjs (185L)
                                                                            +-- evidence-pipeline.mjs (149L)
```

## 3. Single Authoritative Owner
All state transitions, policy checks, cryptographic verifications, checkpoint commits, and recursive eligibility evaluations are owned by `OperationalGovernanceService`. HTTP, MCP, and React UI are thin client layers.
