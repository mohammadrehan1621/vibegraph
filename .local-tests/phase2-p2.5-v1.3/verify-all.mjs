import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname;
const v13 = JSON.parse(execFileSync('node', ['test-p25-v13.mjs'], { cwd: root, encoding: 'utf8' }));
const completeness = JSON.parse(fs.readFileSync(path.join(root, 'EVIDENCE_COMPLETENESS.json'), 'utf8'));
if (!v13.ok || !Array.isArray(completeness.categories)) process.exit(1);
console.log(JSON.stringify({ ok: true, v13, completenessCategories: completeness.categories.length, actualVerifiedComplete: false }, null, 2));
