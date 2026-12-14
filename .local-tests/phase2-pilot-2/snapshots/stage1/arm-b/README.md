# configGuard

Zero-dependency configuration validation and deterministic diffing utility (`src/configGuard.mjs`).

## API

### `validateConfig(config, schema)`
Validates that `config` and `schema` are plain objects, enforces `schema.required` keys, and checks `schema.types` (`string`, `number`, `boolean`). Returns `boolean`.

### `diffConfigs(prevConfig, nextConfig)`
Computes a deterministically sorted diff between two configuration objects, returning `{ added, removed, changed }`.

## Running Tests

```bash
node --test test/configGuard.test.mjs
```
