# configGuard

Zero-dependency configuration validation and deterministic diffing utility (`src/configGuard.mjs`).

## API

### `validateConfig(config, schema, options = {})`
Validates that `config` and `schema` are plain objects, enforces `schema.required` keys, and checks `schema.types` (`string`, `number`, `boolean`). When `options.strictKeys === true`, rejects any unknown key in `config` not declared in `schema.types`. Returns `true` when valid.

### `diffConfigs(prevConfig, nextConfig)`
Computes a deterministically sorted diff between two configuration objects, returning `{ added, removed, changed }`.

## Running Tests

```bash
node --test test/configGuard.test.mjs
```
