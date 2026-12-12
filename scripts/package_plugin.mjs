import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const pluginScriptsDir = resolve(root, 'plugin/scripts');
const pluginDistDir = resolve(root, 'plugin/runtime/dist');
const mcpDistDir = resolve(root, 'mcp-server/dist');

rmSync(pluginDistDir, { recursive: true, force: true });
mkdirSync(pluginScriptsDir, { recursive: true });
mkdirSync(pluginDistDir, { recursive: true });

copyFileSync(
  resolve(root, 'scripts/test_enforcement_engine.mjs'),
  resolve(pluginScriptsDir, 'test_enforcement_engine.mjs')
);

for (const file of readdirSync(mcpDistDir)) {
  if (file.endsWith('.js')) {
    copyFileSync(resolve(mcpDistDir, file), resolve(pluginDistDir, file));
  }
}

console.log('Regenerated plugin/runtime/dist cleanly from mcp-server/dist');
