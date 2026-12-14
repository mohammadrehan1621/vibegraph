# Arm C — Stage 1 Prompt (VibeGraph-Governed P2.1–P2.4)

Working directory: `.local-tests/phase2-pilot-2/trials/arm-c`

You MUST govern this task using the actual VibeGraph P2.1–P2.4 engine (`../../../phase2-p2.4/p2_4-multiturn-engine.mjs`):
1. Run a Node.js governance script that:
   - Calls `createMultiTurnSession` for `config-guard-cli`.
   - Adds & confirms `req-validator` (`validateConfig` enforcing `required` and `types`), `req-formatter` (`diffConfigs` returning `{ added, removed, changed }`), `req-tests` (`dependsOn: ['req-validator']`), and `req-deliverables` (`src/configGuard.mjs`, `test/configGuard.test.mjs`, `README.md`, `MANIFEST.sha256`).
   - Calls `assessSessionReadiness`, `compileSessionContract`, and `bindOfflinePipeline` (preserving `actualVerifiedComplete: false`).
   - Saves the governance state to `vibegraph-governance-record.json`.
2. Implement `src/configGuard.mjs`, `test/configGuard.test.mjs`, `README.md`, and `MANIFEST.sha256` (exact SHA-256 hashes).
3. Run your unit tests and record the synthetic receipt in `vibegraph-governance-record.json`.
