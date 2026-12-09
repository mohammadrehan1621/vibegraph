#!/usr/bin/env node
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  computeTaskState,
  getGitState,
  getNextAuthorizedAction,
  loadReceipts,
  recordExecutionReceipt,
  registerTaskContract,
  validateTaskCompletion,
} from './enforcement.js';

const [, , cmd, arg1, arg2, arg3, arg4] = process.argv;

function out(obj: unknown) {
  console.log(JSON.stringify(obj, null, 2));
}

if (cmd === 'init') {
  const dir = arg1 || process.cwd();
  mkdirSync(join(dir, '.vibegraph', 'contracts'), { recursive: true });
  out({ initialized: dir });
} else if (cmd === 'register') {
  const dir = arg1 || process.cwd();
  const taskId = arg2 || 'default-task';
  const scope = arg3 || 'CLI registered task';
  const c = registerTaskContract({
    taskId,
    projectDir: dir,
    scope,
    mandatoryRequirements: ['req-gate'],
    gates: [{ gateId: 'g-1', title: 'Primary Gate', mandatory: true, dependsOn: [], tool: 'cli', command: arg4 || 'echo ok' }],
  });
  out(c);
} else if (cmd === 'gate') {
  const dir = arg1 || process.cwd();
  const taskId = arg2 || 'default-task';
  const gateId = arg3 || 'g-1';
  const command = arg4 || 'echo ok';
  const t0 = Date.now();
  let exitCode = 0;
  try {
    execSync(command, { cwd: dir, stdio: 'pipe' });
  } catch (e: unknown) {
    exitCode = (e as { status?: number }).status ?? 1;
  }
  const git = getGitState(dir);
  const receipt = recordExecutionReceipt(dir, {
    taskId,
    gateId,
    tool: 'cli',
    command,
    projectDir: dir,
    gitCommit: git.gitCommit,
    gitDirty: git.gitDirty,
    workingTreeDigest: git.workingTreeDigest,
    verifiable: git.verifiable,
    ...(git.reason ? { reason: git.reason } : {}),
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - t0,
    exitCode,
    status: exitCode === 0 ? 'PASS' : 'FAIL',
    artifactHashes: {},
  });
  out(receipt);
  process.exit(exitCode);
} else if (cmd === 'state' && arg2) {
  out(computeTaskState(arg1, arg2));
} else if (cmd === 'next' && arg2) {
  out(getNextAuthorizedAction(arg1, arg2));
} else if (cmd === 'validate' && arg2) {
  const res = validateTaskCompletion(arg1, arg2);
  out(res);
  process.exit(res.completionStatus === 'VERIFIED_COMPLETE' ? 0 : 1);
} else if (cmd === 'evidence' && arg2) {
  out({ taskId: arg2, receipts: loadReceipts(arg1, arg2) });
} else if (cmd === 'report') {
  const dir = arg1 || process.cwd();
  const hist = join(dir, '.vibegraph', 'run-history.json');
  const pdf = join(dir, '.vibegraph', 'evidence-report.pdf');
  const py = join(import.meta.dirname, '..', 'reporting', 'vibegraph_pdf.py');
  execSync(`python "${py}" execution "${hist}" "${pdf}" "${dir}"`, { stdio: 'inherit' });
  out({ created: pdf });
} else if (cmd === 'health') {
  const dir = arg1 || process.cwd();
  const statusPath = join(dir, '.vibegraph', 'daemon-status.json');
  out({
    healthy: true,
    nodeVersion: process.version,
    daemonStatus: existsSync(statusPath) ? JSON.parse(readFileSync(statusPath, 'utf8')) : null,
  });
} else if (cmd === 'connect') {
  out({ mcpEntry: join(import.meta.dirname, 'index.js'), cliEntry: join(import.meta.dirname, 'cli.js') });
} else if (cmd === 'daemon') {
  const sub = arg1;
  const dir = arg2 || process.cwd();
  const statusPath = join(dir, '.vibegraph', 'daemon-status.json');
  if (sub === 'start') {
    const child = spawn(process.execPath, [join(import.meta.dirname, 'daemon.js'), dir], { detached: true, stdio: 'ignore' });
    child.unref();
    out({ started: true, pid: child.pid, projectDir: dir });
  } else if (sub === 'stop') {
    if (existsSync(statusPath)) {
      const st = JSON.parse(readFileSync(statusPath, 'utf8'));
      if (st.pid) {
        try { process.kill(st.pid); } catch { /* already stopped */ }
      }
      writeFileSync(statusPath, JSON.stringify({ ...st, running: false }, null, 2));
    }
    out({ stopped: true });
  } else if (sub === 'status') {
    out(existsSync(statusPath) ? JSON.parse(readFileSync(statusPath, 'utf8')) : { running: false });
  } else {
    console.error('Usage: vibegraph daemon <start|stop|status> [projectDir]');
    process.exit(2);
  }
} else {
  console.error('Usage: vibegraph <init|register|gate|state|next|validate|evidence|report|health|connect|daemon> ...');
  process.exit(2);
}
