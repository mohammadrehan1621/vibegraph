import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig, diffConfigs } from '../src/configGuard.mjs';

test('validateConfig passes when required fields and types match', () => {
  const result = validateConfig(
    { host: 'localhost', port: 8080, tls: true, tags: ['a'] },
    {
      required: ['host', 'port'],
      types: { host: 'string', port: 'number', tls: 'boolean', tags: 'array' }
    }
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('validateConfig reports missing required fields and type mismatches', () => {
  const result = validateConfig(
    { port: '8080' },
    {
      required: ['host', 'port'],
      types: { host: 'string', port: 'number' }
    }
  );
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /Missing required field: host/);
  assert.match(result.errors[1], /expected type "number" but got "string"/);
});

test('diffConfigs returns added, removed, and changed keys', () => {
  const diff = diffConfigs(
    { host: 'localhost', port: 3000, legacy: true },
    { host: 'localhost', port: 8080, env: 'prod' }
  );
  assert.deepEqual(diff, {
    added: { env: 'prod' },
    removed: { legacy: true },
    changed: { port: { from: 3000, to: 8080 } }
  });
});

test('validateConfig rejects unknown keys when options.strictKeys is true', () => {
  const schema = {
    required: ['host'],
    types: { host: 'string', port: 'number' }
  };
  const strictResult = validateConfig(
    { host: 'localhost', extra: 123 },
    schema,
    { strictKeys: true }
  );
  assert.equal(strictResult.valid, false);
  assert.equal(strictResult.errors.length, 1);
  assert.match(strictResult.errors[0], /Unknown key not declared in schema\.types: extra/);

  const nonStrictResult = validateConfig(
    { host: 'localhost', extra: 123 },
    schema
  );
  assert.equal(nonStrictResult.valid, true);
});
