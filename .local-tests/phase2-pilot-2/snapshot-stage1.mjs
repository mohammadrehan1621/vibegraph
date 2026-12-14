import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
for (const arm of ['arm-a', 'arm-b', 'arm-c']) {
  const src = path.join(__dirname, 'trials', arm);
  const dst = path.join(__dirname, 'snapshots', 'stage1', arm);
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}
console.log(JSON.stringify({ ok: true, stage1Snapshotted: ['arm-a', 'arm-b', 'arm-c'] }));
