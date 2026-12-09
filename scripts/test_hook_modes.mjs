import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerTaskContract } from '../mcp-server/dist/enforcement.js';

const HANDLER = 'C:/Users/rehan/.gemini/config/plugins/vibegraph/runtime/dist/hook-handler.js';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_modes_'));

function runHook(payload, modeEnv) {
  const env = { ...process.env };
  if (modeEnv) env.VIBEGRAPH_HOOK_MODE = modeEnv;
  else delete env.VIBEGRAPH_HOOK_MODE;
  try {
    const out = execSync(`node "${HANDLER}"`, { input: JSON.stringify(payload), encoding: 'utf8', env });
    return { exit: 0, out: out.trim() };
  } catch (e) {
    return { exit: e.status, out: (e.stdout || '').trim() };
  }
}

try {
  registerTaskContract({
    taskId: 'conv-1',
    projectDir: tmp,
    scope: 'Test 3 modes',
    mandatoryRequirements: ['req-1'],
    gates: [{ gateId: 'g-1', title: 'Gate 1', mandatory: true, dependsOn: [], tool: 'cli', command: 'echo ok' }],
  });

  const stopPayload = { hookEventName: 'Stop', cwd: tmp, conversationId: 'conv-1' };
  const obs = runHook(stopPayload); // default OBSERVATION
  const dis = runHook(stopPayload, 'DISABLED');
  const enf = runHook(stopPayload, 'ENFORCEMENT');

  console.log(
    JSON.stringify(
      {
        observationDefault: obs,
        disabled: dis,
        enforcement: enf,
        passed: obs.exit === 0 && dis.exit === 0 && enf.exit === 2 && enf.out.includes('deny'),
      },
      null,
      2
    )
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
