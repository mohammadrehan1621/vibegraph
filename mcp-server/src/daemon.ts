import { watch, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeTaskState, getGitState, loadContract } from './enforcement.js';

const projectDir = process.argv[2] || process.cwd();
const contractsDir = join(projectDir, '.vibegraph', 'contracts');
const statusFile = join(projectDir, '.vibegraph', 'daemon-status.json');

let debounceTimer: NodeJS.Timeout | null = null;
let eventsObserved = 0;

function reconcile(trigger: string) {
  const git = getGitState(projectDir);
  const contracts: Record<string, unknown> = {};
  if (existsSync(contractsDir)) {
    for (const f of readdirSync(contractsDir)) {
      if (!f.endsWith('.contract.json')) continue;
      const taskId = f.replace(/\.contract\.json$/, '');
      try {
        const st = computeTaskState(projectDir, taskId);
        contracts[taskId] = st.gateStates;
      } catch {
        // ignore malformed contract
      }
    }
  }
  writeFileSync(
    statusFile,
    JSON.stringify(
      {
        pid: process.pid,
        running: true,
        projectDir,
        lastReconcile: new Date().toISOString(),
        trigger,
        eventsObserved,
        git,
        contracts,
      },
      null,
      2
    ),
    'utf8'
  );
}

reconcile('startup');

const watcher = watch(projectDir, { recursive: true }, (_event, filename) => {
  if (!filename) return;
  const norm = filename.replace(/\\/g, '/');
  if (norm.startsWith('.git/') || norm.startsWith('node_modules/') || norm.startsWith('.vibegraph/') || norm.startsWith('dist/')) {
    return;
  }
  eventsObserved++;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => reconcile(`fs:${norm}`), 150);
});

function shutdown() {
  watcher.close();
  writeFileSync(
    statusFile,
    JSON.stringify({ pid: process.pid, running: false, stoppedAt: new Date().toISOString(), eventsObserved }, null, 2),
    'utf8'
  );
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
