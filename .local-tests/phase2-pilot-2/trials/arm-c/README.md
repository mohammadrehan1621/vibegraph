# config-guard-cli

Lightweight configuration validation and diffing utility governed by VibeGraph P2.1–P2.4.

## API

- `validateConfig(config, schema, options)`: Validates `config` against `schema.required` and `schema.types` (and rejects unknown keys not declared in `schema.types` when `options.strictKeys === true`), returning `{ valid, errors }`.
- `diffConfigs(prevConfig, nextConfig)`: Computes `{ added, removed, changed }` between two configuration objects.

## Running Tests

```bash
node --test test/configGuard.test.mjs
```
