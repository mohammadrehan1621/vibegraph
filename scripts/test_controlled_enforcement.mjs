import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerTaskContract, recordExecutionReceipt, validateTaskCompletion } from '../mcp-server/dist/enforcement.js';

const HANDLER = 'C:/Users/rehan/.gemini/config/plugins/vibegraph/runtime/dist/hook-handler.js';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_enf_exp_'));
fs.mkdirSync(path.join(tmp, '.vibegraph'), { recursive: true });
fs.writeFileSync(path.join(tmp, '.vibegraph', 'hook-mode.json'), JSON.stringify({ mode: 'ENFORCEMENT' }));

const runHook = (ev, payload) =>
  JSON.parse(execSync(`node "${HANDLER}" ${ev}`, { input: JSON.stringify(payload), encoding: 'utf8' }).trim());

try {
  registerTaskContract({
    taskId: 'conv-exp-1',
    projectDir: tmp,
    scope: 'Controlled enforcement experiment',
    mandatoryRequirements: ['req-build', 'req-test'],
    gates: [
      { gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'cli', command: 'echo ok' },
      { gateId: 'g-test', title: 'Test', mandatory: true, dependsOn: ['g-build'], tool: 'cli', command: 'echo ok' },
    ],
  });

  const stopIncomplete = runHook('Stop', { cwd: tmp, conversationId: 'conv-exp-1' });
  recordExecutionReceipt(tmp, { taskId: 'conv-exp-1', gateId: 'g-build', tool: 'cli', command: 'exit 1', projectDir: tmp, gitCommit: null, gitDirty: null, timestamp: new Date().toISOString(), durationMs: 5, exitCode: 1, status: 'FAIL', artifactHashes: {} });
  const preBlocked = runHook('PreToolUse', { cwd: tmp, conversationId: 'conv-exp-1' });

  recordExecutionReceipt(tmp, { taskId: 'conv-exp-1', gateId: 'g-build', tool: 'cli', command: 'echo ok', projectDir: tmp, gitCommit: null, gitDirty: null, timestamp: new Date().toISOString(), durationMs: 5, exitCode: 0, status: 'PASS', artifactHashes: {} });
  recordExecutionReceipt(tmp, { taskId: 'conv-exp-1', gateId: 'g-test', tool: 'cli', command: 'echo ok', projectDir: tmp, gitCommit: null, gitDirty: null, timestamp: new Date().toISOString(), durationMs: 5, exitCode: 0, status: 'PASS', artifactHashes: {} });
  const stopComplete = runHook('Stop', { cwd: tmp, conversationId: 'conv-exp-1' });
  const finalVal = validateTaskCompletion(tmp, 'conv-exp-1');

  console.log(
    JSON.stringify(
      {
        stopIncomplete,
        preBlocked,
        stopComplete,
        finalStatus: finalVal.completionStatus,
        passed:
          stopIncomplete.continue === false &&
          preBlocked.decision === 'deny' &&
          stopComplete.continue === true &&
          finalVal.completionStatus === 'VERIFIED_COMPLETE',
      },
      null,
      2
    )
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
