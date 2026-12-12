import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const docsSrc = readFileSync(resolve(root, 'src/pages/DocsPage.tsx'), 'utf8');
const appSrc = readFileSync(resolve(root, 'src/App.tsx'), 'utf8');
const studioSrc = readFileSync(resolve(root, 'src/pages/StudioPage.tsx'), 'utf8');
const distIndex = readFileSync(resolve(root, 'dist/index.html'), 'utf8');

assert.equal(/Users\/rehan/i.test(docsSrc), false, 'DocsPage.tsx must not contain personal Windows paths');
assert.ok(docsSrc.includes('vibegraph-mcp@0.2.1'), 'DocsPage.tsx must reference vibegraph-mcp@0.2.1');
assert.ok(docsSrc.includes('Canonical Exposed MCP Tools'), 'DocsPage.tsx must document canonical exposed MCP tools');
assert.ok(docsSrc.includes('28 canonical MCP tools'), 'DocsPage.tsx must cite 28 canonical MCP tools');
assert.ok(appSrc.includes("label: 'INTENT STUDIO'"), 'App.tsx nav must label Intent Studio as INTENT STUDIO');
assert.ok(appSrc.includes('isPipelineStudio'), 'App.tsx must guard pipeline toolbar/canvas behind isPipelineStudio');
assert.equal(appSrc.includes('22 MCP Tools'), false, 'App.tsx must not contain outdated 22 MCP Tools text');
assert.ok(studioSrc.includes('/studio/sky-hero.webp'), 'StudioPage.tsx must use /studio/sky-hero.webp');
assert.equal(studioSrc.includes('<iframe'), false, 'StudioPage.tsx must not embed an iframe');
assert.ok(studioSrc.includes('RECONCILE_SAVED_STATE'), 'StudioPage.tsx must retain saved-state reconciliation');
assert.ok(studioSrc.includes('reconciledFromUnsupported'), 'StudioPage.tsx must retain unsupported->supported reconciliation');
assert.ok(studioSrc.includes('totalWizardSteps'), 'StudioPage.tsx must retain step-count & progress parity');
assert.ok(distIndex.includes('rel="icon"'), 'Built index.html must include inline icon to avoid favicon 404');

console.log(JSON.stringify({ ok: true, websiteIntegrationChecksPassed: true, studioReconciliationChecksRetained: true }));
