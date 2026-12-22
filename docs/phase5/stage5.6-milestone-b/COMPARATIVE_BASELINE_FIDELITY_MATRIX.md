# Comparative Baseline Fidelity Matrix — Stage 5.6 Milestone B

| Baseline | Implementation in Milestone B | Fidelity Classification | Notes / Limitations |
| :--- | :--- | :--- | :--- |
| **A — Competent Conventional Engineering** | Runs real `node` verification scripts for the workload's applicable checks with standard exit-code gating. | `FUNCTIONALLY_QUALIFIED` | Not weakened; behaves identically to B when all checks are run conventionally. |
| **B — Full Verification** | Executes **all** applicable real verification scripts unconditionally on every change. | `FUNCTIONALLY_QUALIFIED` | Equivalence with A is explicitly reported where both execute the full suite. |
| **C — Actual Stage 5.1 Scoped Evidence** | Calls real `evaluateScopedEvidence()` from `mcp-server/dist/enforcement.js` on isolated fixture files. | `QUALIFIED_WITH_LIMITATIONS` | Direct module call; does not invoke live MCP transport. |
| **D — Actual Integrated Modules** | Calls real `enforcement.js` + `dependency-graph.js` (`buildDependencyGraph`, `analyzeDependencyImpact`) + `verification-planner.js` (`buildVerificationPlan`) + Stage 5.4 `beginVerificationOperation`/`getInFlightOperations`. | `QUALIFIED_WITH_LIMITATIONS` | Direct module integration; full live HTTP/MCP transport overhead is not included here. |
| **AI Tool-Call / Token Comparison** | Deferred (`TELEMETRY_UNAVAILABLE`). | `TECHNICALLY_INFEASIBLE_CURRENT_BOUNDARIES` | Reliable provider telemetry is not available in this isolated harness. |
