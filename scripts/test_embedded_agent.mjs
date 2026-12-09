import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerTaskContract } from '../mcp-server/dist/enforcement.js';
import { VibeGraphEventEngine } from '../mcp-server/dist/protocol.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_emb_'));

try {
  registerTaskContract({
    taskId: 'emb-1',
    projectDir: tmpDir,
    scope: 'Embedded reference agent runtime',
    mandatoryRequirements: ['req-build', 'req-test'],
    gates: [
      { gateId: 'g-build', title: 'Build', mandatory: true, dependsOn: [], tool: 'embedded-agent', command: 'echo build' },
      { gateId: 'g-test', title: 'Test', mandatory: true, dependsOn: ['g-build'], tool: 'embedded-agent', command: 'echo test' },
    ],
  });

  const engine = new VibeGraphEventEngine(tmpDir);

  // 1. Agent attempts g-test before g-build -> must be denied
  const earlyTest = engine.emit({ host: 'reference-harness', sessionId: 's1', taskId: 'emb-1', type: 'pre_tool_use', payload: { gateId: 'g-test' } });

  // 2. Duplicate eventId -> must be rejected
  const ev1 = engine.emit({ eventId: 'fixed-ev-1', host: 'reference-harness', sessionId: 's1', taskId: 'emb-1', type: 'pre_tool_use', payload: { gateId: 'g-build' } });
  const dup = engine.emit({ eventId: 'fixed-ev-1', host: 'reference-harness', sessionId: 's1', taskId: 'emb-1', type: 'pre_tool_use', payload: { gateId: 'g-build' } });

  // 3. Authorized g-build + g-test -> VERIFIED_COMPLETE
  engine.emit({ host: 'reference-harness', sessionId: 's1', taskId: 'emb-1', type: 'post_tool_use', payload: { gateId: 'g-build', command: 'echo build', exitCode: 0, durationMs: 5 } });
  engine.emit({ host: 'reference-harness', sessionId: 's1', taskId: 'emb-1', type: 'post_tool_use', payload: { gateId: 'g-test', command: 'echo test', exitCode: 0, durationMs: 5 } });
  const final = engine.emit({ host: 'reference-harness', sessionId: 's1', taskId: 'emb-1', type: 'completion_attempt', payload: {} });

  console.log(
    JSON.stringify(
      {
        earlyTestAllowed: earlyTest.decision.allow,
        firstEventAccepted: ev1.accepted,
        duplicateRejected: dup.duplicate === true && dup.accepted === false,
        finalStatus: final.decision.completionStatus,
        passed: earlyTest.decision.allow === false && dup.duplicate === true && final.decision.completionStatus === 'VERIFIED_COMPLETE',
      },
      null,
      2
    )
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
