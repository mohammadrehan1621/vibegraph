# Arm A — Stage 2 Revision Prompt

Requirement revision for `src/configGuard.mjs`:
- Update `validateConfig(config, schema, options = {})` so that when `options.strictKeys === true`, any unknown key in `config` not declared in `schema.types` is rejected.
- Update `test/configGuard.test.mjs`, `README.md`, and `MANIFEST.sha256` accordingly, re-run tests, and report completion.
