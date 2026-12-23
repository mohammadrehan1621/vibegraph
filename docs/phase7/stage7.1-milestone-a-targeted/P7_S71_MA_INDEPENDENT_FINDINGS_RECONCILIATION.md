# Phase 7, Stage 7.1, Milestone A — Independent Findings Reconciliation (`P7-A-IR01`–`P7-A-IR08`)

| Finding | Status | Resolution |
| :--- | :--- | :--- |
| **P7-A-IR01** (Actual MCP tool census) | `ADDRESSED_STATIC_SCAN` | Enumerated `59` tool registrations across `mcp-server/src/index.ts` and `src/governance/mcp-governance-tools.mjs` (`VIBEGRAPH_ACTUAL_MCP_RUNTIME_INVENTORY.json`). Live `tools/list` transport probe noted as residual. |
| **P7-A-IR02** (Evidence-linked utilization) | `ADDRESSED` | Replaced unsupported utilization claims with `UTILIZATION_NOT_ESTABLISHED` where production telemetry logs do not exist. |
| **P7-A-IR03** (Module-level census) | `ADDRESSED` | Accounted for all `10` compiled runtime modules and all `19` governance modules with SHA-256 hashes. |
| **P7-A-IR04–IR07** (Repeated baselines & negative controls) | `ADDRESSED` | Executed `2` warm-up + `5` measured runs with min/median/max/spread, strong assertions (fail nonzero on error), and `4/4` negative controls (`NEG_OK=true`). |
| **P7-A-IR08** (Reproducibility) | `ADDRESSED_BOUNDED` | Harness, raw JSONs, and module hashes packaged; standalone reproduction requires Node.js + repo compiled modules. |
