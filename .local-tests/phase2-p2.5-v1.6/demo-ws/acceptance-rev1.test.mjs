import assert from 'node:assert/strict';
import { normalizeText } from './src/normalize.mjs';

assert.throws(() => normalizeText(null), TypeError);
assert.equal(normalizeText('  hello\r\nworld \r\n '), 'hello\nworld');
assert.equal(normalizeText('\rline1\rline2\n'), 'line1\nline2');
console.log(JSON.stringify({ ok: true, rev1ChecksPassed: 3 }));
