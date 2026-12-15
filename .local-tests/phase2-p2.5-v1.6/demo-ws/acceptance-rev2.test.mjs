import assert from 'node:assert/strict';
import { normalizeText } from './src/normalize.mjs';

assert.throws(() => normalizeText(null), TypeError);
assert.equal(normalizeText('  hello   \t world \r\n foo\t\tbar  '), 'hello world\nfoo bar');
console.log(JSON.stringify({ ok: true, rev2ChecksPassed: 2 }));
