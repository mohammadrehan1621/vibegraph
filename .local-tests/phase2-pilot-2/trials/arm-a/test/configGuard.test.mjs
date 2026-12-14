import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig, diffConfigs } from '../src/configGuard.mjs';

describe('validateConfig', () => {
  it('rejects non-object config and schema', () => {
    assert.deepEqual(validateConfig(null, {}).valid, false);
    assert.deepEqual(validateConfig([], {}).valid, false);
    assert.deepEqual(validateConfig('str', {}).valid, false);
    assert.deepEqual(validateConfig({}, null).valid, false);
    assert.deepEqual(validateConfig({}, []).valid, false);
    assert.deepEqual(validateConfig({}, 123).valid, false);
  });

  it('enforces required keys', () => {
    const schema = { required: ['host', 'port'] };
    const missing = validateConfig({ host: 'localhost' }, schema);
    assert.equal(missing.valid, false);
    assert.ok(missing.errors.some((e) => e.includes('port')));

    const present = validateConfig({ host: 'localhost', port: 8080 }, schema);
    assert.equal(present.valid, true);
    assert.deepEqual(present.errors, []);
  });

  it('enforces string, number, and boolean types', () => {
    const schema = {
      required: ['name', 'retries', 'enabled'],
      types: {
        name: 'string',
        retries: 'number',
        enabled: 'boolean',
      },
    };

    const valid = validateConfig({ name: 'app', retries: 3, enabled: true }, schema);
    assert.equal(valid.valid, true);
    assert.deepEqual(valid.errors, []);

    const invalid = validateConfig({ name: 42, retries: '3', enabled: 'true' }, schema);
    assert.equal(invalid.valid, false);
    assert.equal(invalid.errors.length, 3);

    const nanCheck = validateConfig({ name: 'app', retries: Number.NaN, enabled: false }, schema);
    assert.equal(nanCheck.valid, false);
  });

  it('rejects unknown keys when options.strictKeys is true', () => {
    const schema = {
      required: ['host'],
      types: { host: 'string', port: 'number' },
    };

    const permissive = validateConfig({ host: 'localhost', extra: true }, schema);
    assert.equal(permissive.valid, true);

    const strict = validateConfig({ host: 'localhost', extra: true }, schema, { strictKeys: true });
    assert.equal(strict.valid, false);
    assert.ok(strict.errors.some((e) => e.includes('extra')));

    const strictValid = validateConfig({ host: 'localhost', port: 8080 }, schema, { strictKeys: true });
    assert.equal(strictValid.valid, true);
  });
});

describe('diffConfigs', () => {
  it('returns deterministically sorted added, removed, and changed keys', () => {
    const prev = { z: 1, a: 'old', m: true, b: { nested: 1 } };
    const next = { a: 'new', c: 3, b: { nested: 2 }, d: false };

    const diff = diffConfigs(prev, next);
    assert.deepEqual(diff, {
      added: ['c', 'd'],
      removed: ['m', 'z'],
      changed: ['a', 'b'],
    });
  });

  it('returns empty arrays for identical configs', () => {
    const diff = diffConfigs({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] });
    assert.deepEqual(diff, { added: [], removed: [], changed: [] });
  });

  it('throws TypeError for non-object inputs', () => {
    assert.throws(() => diffConfigs(null, {}), TypeError);
    assert.throws(() => diffConfigs({}, []), TypeError);
  });
});
