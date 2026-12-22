# Measurement Boundaries and Limitations — Stage 5.6 Milestone C

- **Direct module execution vs. live MCP:** Milestone C invokes compiled modules directly; live stdio/HTTP MCP transport latency is excluded.
- **Process-tree CPU & peak memory:** `process.cpuUsage()` and sampled `process.memoryUsage().rss` measure the parent Node process only, not total child process-tree CPU or true OS peak memory.
- **AI telemetry:** `TELEMETRY_UNAVAILABLE` (not estimated or fabricated).
- **Scale:** Small isolated fixture (`3` modules, `3` check scripts); no large benchmark campaign executed.
- **Scientific superiority:** `NOT_ESTABLISHED`.
