# Actual Interface Correspondence Matrix — Stage 5.6 Milestone C

| Module | Exported Function | Required Contract | Milestone C Invocation | Validated Return |
| :--- | :--- | :--- | :--- | :--- |
| `mcp-server/dist/enforcement.js` | `evaluateScopedEvidence(projectDir, scope)` | `scope.inputs: string[]` (non-empty) | `{ inputs: ['modA.mjs'] }` | `supported === true`, `digest` |
| `mcp-server/dist/enforcement.js` | `getInFlightOperations(projectDir, taskId)` | `(projectDir, taskId)` | `(projDir, 'MC-AW08-TASK')` | Object/array of in-flight ops |
| `mcp-server/dist/dependency-graph.js` | `buildDependencyGraph(input)` | `nodes[].kind`, `edges[].type`, `edges[].certainty: 'CERTAIN' \| 'UNCERTAIN'` | Valid 7-node, 5-edge graph | `graphDigest` present |
| `mcp-server/dist/verification-planner.js` | `buildVerificationPlan(input)` | `obligations[].gateId`, `evidenceStates`, `changedNodes` | Valid 3-obligation input | Plan object (no swallowed exceptions) |
