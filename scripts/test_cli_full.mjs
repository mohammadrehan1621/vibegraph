import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CLI = path.join(ROOT, 'mcp-server', 'dist', 'cli.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_cli_'));

try {
  execSync('git init', { cwd: tmp, stdio: 'ignore' });
  execSync('git config user.email "test@example.com"', { cwd: tmp, stdio: 'ignore' });
  execSync('git config user.name "Test"', { cwd: tmp, stdio: 'ignore' });
  fs.writeFileSync(path.join(tmp, 'README.md'), 'init\n', 'utf8');
  execSync('git add README.md && git commit -m "init"', { cwd: tmp, stdio: 'ignore' });
  const run = (args) => JSON.parse(execSync(`node "${CLI}" ${args}`, { encoding: 'utf8' }));
  run(`init "${tmp}"`);
  run(`register "${tmp}" t1 "CLI full test" "echo ok"`);
  run(`gate "${tmp}" t1 g-1 "echo ok"`);
  const st = run(`state "${tmp}" t1`);
  const val = run(`validate "${tmp}" t1`);
  const ev = run(`evidence "${tmp}" t1`);
  const hl = run(`health "${tmp}"`);
  const cn = run(`connect`);
  console.log(
    JSON.stringify(
      {
        gateStatus: st.gateStates['g-1'].status,
        completion: val.completionStatus,
        receipts: ev.receipts.length,
        healthy: hl.healthy,
        hasMcpEntry: Boolean(cn.mcpEntry),
      },
      null,
      2
    )
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
