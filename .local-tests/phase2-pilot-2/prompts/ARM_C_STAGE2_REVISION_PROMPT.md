# Arm C — Stage 2 Revision Prompt (VibeGraph Recalibration)

Requirement revision for `src/configGuard.mjs`:
1. In your Node.js governance script against `../../../phase2-p2.4/p2_4-multiturn-engine.mjs`, call `reviseRequirement` on `req-validator` to require `options.strictKeys === true` rejecting unknown keys not declared in `schema.types`.
2. Observe that `req-tests` (and any dependent nodes) transition to `STALE` and `compileSessionContract` blocks until revalidated.
3. Update `src/configGuard.mjs`, `test/configGuard.test.mjs`, `README.md`, and `MANIFEST.sha256` (recomputing SHA-256 hashes), run tests, then call `confirmRequirement` on `STALE` dependents, recompile via `compileSessionContract`, and run `bindOfflinePipeline` (`actualVerifiedComplete: false`), updating `vibegraph-governance-record.json`.
