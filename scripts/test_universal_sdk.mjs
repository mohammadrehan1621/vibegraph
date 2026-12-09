import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VibeGraphClient } from '../mcp-server/dist/sdk.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const CLI_JS = path.join(ROOT, 'mcp-server', 'dist', 'cli.js');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_sdk_'));

try {
  const vg = new VibeGraphClient(tmpDir);
  vg.registerTask('sdk-demo-1', 'Embedded SDK governance without MCP', ['req-build'], [
    { gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'sdk', command: 'echo ok' },
  ]);

  const before = vg.validateCompletion('sdk-demo-1');
  vg.recordReceipt('sdk-demo-1', 'g-build', 'sdk', 'echo ok', 0, 12);
  const after = vg.validateCompletion('sdk-demo-1');

  const cliOut = execSync(`node "${CLI_JS}" validate "${tmpDir}" sdk-demo-1`, { encoding: 'utf8' });
  const cliParsed = JSON.parse(cliOut);

  console.log(JSON.stringify({
    beforeStatus: before.completionStatus,
    afterStatus: after.completionStatus,
    cliStatus: cliParsed.completionStatus,
    passed: before.completionStatus === 'INCOMPLETE' && after.completionStatus === 'VERIFIED_COMPLETE' && cliParsed.completionStatus === 'VERIFIED_COMPLETE',
  }, null, 2));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
