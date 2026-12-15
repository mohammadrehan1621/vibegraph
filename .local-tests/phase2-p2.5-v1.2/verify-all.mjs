import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname;
const p25 = JSON.parse(execFileSync('node', ['test-p25-v12.mjs'], { cwd: root, encoding: 'utf8' }));
const registry = JSON.parse(fs.readFileSync(path.join(root, 'HISTORICAL_CHECKPOINT_REGISTRY.json'), 'utf8'));
if (!p25.ok || registry.length < 13) process.exit(1);
console.log(JSON.stringify({ ok: true, p25, registryCount: registry.length, actualVerifiedComplete: false }, null, 2));
