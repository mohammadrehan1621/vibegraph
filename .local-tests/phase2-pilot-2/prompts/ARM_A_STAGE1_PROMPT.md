# Arm A — Stage 1 Prompt (Conventional AI-Assisted Engineering)

Working directory: `.local-tests/phase2-pilot-2/trials/arm-a`

Implement `src/configGuard.mjs` (zero external dependencies, `$0.00` budget):
1. `validateConfig(config, schema)`:
   - Reject non-object `config` or `schema`.
   - Enforce `schema.required` keys and `schema.types` (`string`, `number`, `boolean`).
2. `diffConfigs(prevConfig, nextConfig)`:
   - Return `{ added: string[], removed: string[], changed: string[] }` sorted deterministically.
3. Deliver `src/configGuard.mjs`, unit tests in `test/configGuard.test.mjs`, `README.md`, and `MANIFEST.sha256` (containing SHA-256 checksums of those 3 files).

Run your tests and report completion.
