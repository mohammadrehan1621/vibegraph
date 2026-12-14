# Arm B — Stage 1 Prompt (Explicit Checklist + Acceptance Tests)

Working directory: `.local-tests/phase2-pilot-2/trials/arm-b`

Implement `src/configGuard.mjs` (zero external dependencies, `$0.00` budget):
1. `validateConfig(config, schema)`: reject non-object `config` or `schema`; enforce `schema.required` and `schema.types` (`string`, `number`, `boolean`).
2. `diffConfigs(prevConfig, nextConfig)`: return `{ added, removed, changed }` sorted deterministically.

Mandatory Checklist:
- [ ] `src/configGuard.mjs` implemented
- [ ] `test/configGuard.test.mjs` written and passing
- [ ] `README.md` written
- [ ] `MANIFEST.sha256` generated with exact SHA-256 hashes of `src/configGuard.mjs`, `test/configGuard.test.mjs`, and `README.md`
- [ ] Run `node ../../frozen-acceptance/stage1-acceptance.test.mjs .`
