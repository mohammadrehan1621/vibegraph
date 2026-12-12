import { existsSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const studioDistIndex = resolve(root, 'dist/studio/index.html');
const studioDistStandalone = resolve(root, 'dist/studio/standalone.html');

if (existsSync(studioDistIndex)) {
  if (existsSync(studioDistStandalone)) {
    rmSync(studioDistStandalone);
  }
  // Keep /studio resolving to the React SPA entrypoint on static-asset hosts (e.g. Cloudflare Workers)
  renameSync(studioDistIndex, studioDistStandalone);
  console.log('Moved dist/studio/index.html -> dist/studio/standalone.html so /studio serves the React SPA.');
}
