import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { OperationalGovernanceService } from '../src/governance/operational-service.mjs';
import { createGovernanceUiServer } from '../src/governance/ui-server.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-pw-e2e-'));
const siteDir = path.join(tmpDir, 'portfolio');
fs.mkdirSync(siteDir, { recursive: true });
fs.writeFileSync(path.join(siteDir, 'index.html'), '<main><h1>Portfolio</h1></main>', 'utf8');

const acceptRev1 = path.join(tmpDir, 'accept-rev1.mjs');
fs.writeFileSync(acceptRev1, `import assert from 'node:assert/strict'; assert.ok(true);`, 'utf8');

const service = new OperationalGovernanceService({
  unifiedStatePath: path.join(tmpDir, 'u.json'),
  authorityStatePath: path.join(tmpDir, 'a.json'),
  operatorSecret: 'sec',
  expectedOperatorId: 'Mohammad Rehan',
  approvedScripts: [acceptRev1],
});

const apiServer = createGovernanceUiServer(service);
await new Promise((r) => apiServer.listen(0, '127.0.0.1', r));
const apiPort = apiServer.address().port;

const distDir = path.resolve('dist');
const mimeTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const staticServer = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((r) => staticServer.listen(0, '127.0.0.1', r));
const staticPort = staticServer.address().port;

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${staticPort}/?page=governance&apiBase=http://127.0.0.1:${apiPort}`, { waitUntil: 'networkidle' });

await page.getByTestId('gov-init-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"portfolio-site"'));

await page.getByTestId('gov-define-req-btn').click();
await page.getByTestId('gov-confirm-btn').click();
await page.getByTestId('gov-compile-btn').click();
await page.getByTestId('gov-authorize-btn').click();
await page.getByTestId('gov-revise-btn').click();
await page.waitForFunction(() => document.querySelector('[data-testid="gov-status-json"]')?.textContent?.includes('"revision": 2'));

await page.getByTestId('gov-export-btn').click();
const statusText = await page.getByTestId('gov-status-json').textContent();
const statusJson = JSON.parse(statusText);
assert.equal(statusJson.projectId, 'portfolio-site');
assert.equal(statusJson.revision, 2);

await page.screenshot({ path: path.resolve('.local-tests/stage3.2-browser-e2e.png'), fullPage: true });
await browser.close();
apiServer.close();
staticServer.close();

console.log(JSON.stringify({
  ok: true,
  browser: 'msedge (Playwright 1.52.0)',
  projectId: statusJson.projectId,
  revision: statusJson.revision,
  screenshot: '.local-tests/stage3.2-browser-e2e.png',
}, null, 2));
