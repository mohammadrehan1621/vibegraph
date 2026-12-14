# configGuard

Zero-dependency configuration validation and deterministic diffing utilities for Node.js (ESM).

## API

### `validateConfig(config, schema)`

Validates a configuration object against a schema:
- Rejects non-object `config` or `schema` (returns `{ valid: false, errors: [...] }`).
- Enforces `schema.required` keys.
- Enforces `schema.types` (`'string'`, `'number'`, `'boolean'`).

Returns `{ valid: boolean, errors: string[] }`.

### `diffConfigs(prevConfig, nextConfig)`

Computes a deterministic diff between two plain configuration objects.

Returns `{ added: string[], removed: string[], changed: string[] }` with all arrays sorted lexicographically.

## Running Tests

```sh
node --test test/configGuard.test.mjs
```
