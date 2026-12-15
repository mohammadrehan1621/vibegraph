import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const csvRows = ['"Algorithm","Hash","Path"'];

for (const arm of ['arm-a', 'arm-b']) {
  const src = path.join(__dirname, 'trials', arm);
  const dst = path.join(__dirname, 'snapshots', 'stage1', arm);
  if (fs.existsSync(dst)) {
    throw new Error(`SNAPSHOT_ALREADY_EXISTS: ${dst} (refusing to overwrite preserved Stage 1 snapshot)`);
  }
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true });

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const h = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex').toUpperCase();
        csvRows.push(`"SHA256","${h}","${full}"`);
      }
    }
  };
  walk(dst);
}

const csvPath = path.join(__dirname, 'stage1-snapshot-sha256.csv');
fs.writeFileSync(csvPath, csvRows.join('\n') + '\n', 'utf8');
console.log(JSON.stringify({ ok: true, stage1Snapshotted: ['arm-a', 'arm-b'], csvEntries: csvRows.length - 1 }));
