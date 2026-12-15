import { execFileSync } from 'node:child_process';

const root = import.meta.dirname;
const v15 = JSON.parse(execFileSync('node', ['test-p25-v15.mjs'], { cwd: root, encoding: 'utf8' }));
const v14 = JSON.parse(execFileSync('node', ['../phase2-p2.5-v1.4/test-p25-v14.mjs'], { cwd: root, encoding: 'utf8' }));
const v13 = JSON.parse(execFileSync('node', ['../phase2-p2.5-v1.3/test-p25-v13.mjs'], { cwd: root, encoding: 'utf8' }));
if (!v15.ok || !v14.ok || !v13.ok) process.exit(1);
console.log(JSON.stringify({ ok: true, v15, v14, v13, actualVerifiedComplete: false }, null, 2));
