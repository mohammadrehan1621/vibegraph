# Measurement Instrumentation Qualification

## Metrics Captured (Actual Runtime Measurements)
- `totalWorkflowMs`: real elapsed time via `performance.now()`.
- `verificationExecMs`: real subprocess execution time for `node` check scripts.
- `governanceOverheadMs`: real time spent calling `enforcement.js`, `dependency-graph.js`, and `verification-planner.js`.
- `cpuUserMicros` / `cpuSystemMicros`: `process.cpuUsage(startCpu)`.
- `memoryRssBytes` / `peakRssBytes`: sampled maximum of `process.memoryUsage().rss` (never RSS delta alone substituted as peak).
- `storageOverheadBytes`: actual byte sizes of persisted contract/receipt/operation files written to disk.
- `recoveryLatencyMs`: elapsed time of an **independent child `node` process** calling `getInFlightOperations()`.

## Repetition & Cache Controls
- Limited repeated campaign: `3` repetitions per workload/baseline in counterbalanced order (`A→B→C→D`, `D→C→B→A`, `B→D→A→C`).
- Initial evidence-generation cost is recorded separately from subsequent evidence-reuse cost (`AW07`).
- No large benchmark campaign is executed.
- AI token telemetry: `TELEMETRY_UNAVAILABLE`.
