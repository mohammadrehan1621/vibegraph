import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const pluginScriptsDir = resolve(root, 'plugin/scripts');
const pluginRuntimeDir = resolve(root, 'plugin/runtime');
const pluginDistDir = resolve(pluginRuntimeDir, 'dist');
const pluginReportingDir = resolve(pluginRuntimeDir, 'reporting');
const mcpDir = resolve(root, 'mcp-server');
const mcpDistDir = resolve(mcpDir, 'dist');

rmSync(pluginDistDir, { recursive: true, force: true });
mkdirSync(pluginScriptsDir, { recursive: true });
mkdirSync(pluginDistDir, { recursive: true });
mkdirSync(pluginReportingDir, { recursive: true });

copyFileSync(
  resolve(root, 'scripts/test_enforcement_engine.mjs'),
  resolve(pluginScriptsDir, 'test_enforcement_engine.mjs')
);

copyFileSync(resolve(mcpDir, 'package.json'), resolve(pluginRuntimeDir, 'package.json'));
copyFileSync(resolve(mcpDir, 'package-lock.json'), resolve(pluginRuntimeDir, 'package-lock.json'));
copyFileSync(
  resolve(mcpDir, 'reporting/vibegraph_pdf.py'),
  resolve(pluginReportingDir, 'vibegraph_pdf.py')
);

for (const file of readdirSync(mcpDistDir)) {
  if (file.endsWith('.js')) {
    copyFileSync(resolve(mcpDistDir, file), resolve(pluginDistDir, file));
  }
}

console.log('Regenerated plugin/runtime cleanly from mcp-server');
