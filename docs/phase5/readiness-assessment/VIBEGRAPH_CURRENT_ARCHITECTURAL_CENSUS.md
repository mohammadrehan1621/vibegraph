# VibeGraph — Current Architectural Census (Phases 0–5)

| Capability Area | Primary Location | Current Status |
| :--- | :--- | :--- |
| Intent & engineering-state correspondence | `mcp-server/dist/enforcement.js`, `src/governance/` | `ACCEPTED_BOUNDED` (Phase 4) |
| Verification coverage & evidence validity | `mcp-server/dist/enforcement.js` | `ACCEPTED_BOUNDED` (Phase 4.2 / Stage 5.1) |
| Authenticated governance state | `src/governance/authenticated-state.mjs` | `ACCEPTED_BOUNDED` (Phase 4.3) |
| Trusted recovery | `src/governance/trusted-recovery.mjs` | `ACCEPTED_BOUNDED` (Phase 4.4) |
| Independent authority | `src/governance/independent-authority.mjs` | `ACCEPTED_BOUNDED` (Phase 4.5 / Stage 5.5 `OPTION_A`) |
| Recursive governance | `src/governance/recursive-governance.mjs` | `ACCEPTED_BOUNDED` (Phase 4.6) |
| Scoped verification | `mcp-server/dist/enforcement.js` (`evaluateScopedEvidence`) | `ACCEPTED_BOUNDED` (Stage 5.1) |
| Engineering dependency graph | `mcp-server/dist/dependency-graph.js` | `ACCEPTED_BOUNDED`, advisory only (Stage 5.2) |
| Adaptive verification planning | `mcp-server/dist/verification-planner.js` | `ACCEPTED_BOUNDED`, advisory only (Stage 5.3) |
| Persistent operational continuity | `mcp-server/dist/enforcement.js` | `ACCEPTED_WITH_DOCUMENTED_QUALIFICATIONS` (`FR54-Q01`–`FR54-Q04`) |
| Comparative engineering research | `scripts/research/stage5.6-md/` | `ACCEPTED_BOUNDED_RESEARCH_WITH_DOCUMENTED_QUALIFICATIONS` (`S56-Q01`–`S56-Q07`) |
| Epistemic Governance | *(not implemented)* | `PROSPECTIVE_RESEARCH_DIRECTION` |
