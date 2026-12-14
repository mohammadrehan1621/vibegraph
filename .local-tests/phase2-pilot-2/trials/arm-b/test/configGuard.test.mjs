import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig, diffConfigs } from '../src/configGuard.mjs';

test('validateConfig rejects non-object config or schema', () => {
  assert.throws(() => validateConfig(null, {}), /config must be/i);
  assert.throws(() => validateConfig([], {}), /config must be/i);
  assert.throws(() => validateConfig('str', {}), /config must be/i);
  assert.throws(() => validateConfig({}, null), /schema must be/i);
  assert.throws(() => validateConfig({}, []), /schema must be/i);
});

test('validateConfig enforces required keys and types', () => {
  const schema = {
    required: ['host', 'port'],
    types: { host: 'string', port: 'number', tls: 'boolean' },
  };

  assert.equal(validateConfig({ host: 'localhost', port: 8080, tls: true }, schema), true);
  assert.throws(() => validateConfig({ host: 'localhost' }, schema), /missing required/i);
  assert.throws(() => validateConfig({ host: 'localhost', port: '8080', tls: 'yes' }, schema), /invalid type/i);
});

test('validateConfig rejects unknown keys when options.strictKeys is true', () => {
  const schema = {
    required: ['host'],
    types: { host: 'string' },
  };

  assert.equal(validateConfig({ host: 'localhost', extra: 123 }, schema), true);
  assert.throws(
    () => validateConfig({ host: 'localhost', extra: 123 }, schema, { strictKeys: true }),
    /unknown key/i
  );
});

test('diffConfigs returns deterministically sorted added, removed, and changed', () => {
  const prev = { z: 1, a: 'old', b: true };
  const next = { d: 4, c: 3, a: 'new', b: true };

  const diff = diffConfigs(prev, next);
  assert.deepEqual(diff, {
    added: ['c', 'd'],
    removed: ['z'],
    changed: ['a'],
  });
});
