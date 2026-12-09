import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerTaskContract } from '../mcp-server/dist/enforcement.js';
import { VibeGraphEventEngine } from '../mcp-server/dist/protocol.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg_xagent_'));

try {
  registerTaskContract({
    taskId: 'xagent-1',
    projectDir: tmpDir,
    scope: 'Cross-agent continuity: Antigravity -> Codex -> Cursor -> OpenCode',
    mandatoryRequirements: ['req-1', 'req-2', 'req-3', 'req-4'],
    gates: [
      { gateId: 'g-1', title: 'Antigravity Init', mandatory: true, dependsOn: [], tool: 'antigravity', command: 'echo 1' },
      { gateId: 'g-2', title: 'Codex Build', mandatory: true, dependsOn: ['g-1'], tool: 'codex', command: 'echo 2' },
      { gateId: 'g-3', title: 'Cursor Lint', mandatory: true, dependsOn: ['g-2'], tool: 'cursor', command: 'echo 3' },
      { gateId: 'g-4', title: 'OpenCode Verify', mandatory: true, dependsOn: ['g-3'], tool: 'opencode', command: 'echo 4' },
    ],
  });

  const engine = new VibeGraphEventEngine(tmpDir);
  engine.emit({ host: 'antigravity', sessionId: 's-ag', taskId: 'xagent-1', type: 'post_tool_use', payload: { gateId: 'g-1', tool: 'antigravity', command: 'echo 1', exitCode: 0 } });
  engine.emit({ host: 'codex', sessionId: 's-cx', taskId: 'xagent-1', type: 'post_tool_use', payload: { gateId: 'g-2', tool: 'codex', command: 'echo 2', exitCode: 0 } });
  engine.emit({ host: 'cursor', sessionId: 's-cu', taskId: 'xagent-1', type: 'post_tool_use', payload: { gateId: 'g-3', tool: 'cursor', command: 'echo 3', exitCode: 0 } });
  engine.emit({ host: 'opencode', sessionId: 's-oc', taskId: 'xagent-1', type: 'post_tool_use', payload: { gateId: 'g-4', tool: 'opencode', command: 'echo 4', exitCode: 0 } });

  const final = engine.emit({ host: 'opencode', sessionId: 's-oc', taskId: 'xagent-1', type: 'completion_attempt', payload: {} });
  console.log(JSON.stringify({ completionStatus: final.decision.completionStatus, passed: final.decision.completionStatus === 'VERIFIED_COMPLETE' }, null, 2));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
