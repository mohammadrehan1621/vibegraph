import { VibeGraphEventEngine } from '../../mcp-server/dist/protocol.js';

const [, , host = 'unknown', eventType = 'post_tool_use', projectDir = process.cwd(), taskId = 'default-task', gateId = 'g-1'] = process.argv;
const engine = new VibeGraphEventEngine(projectDir);
const res = engine.emit({
  host,
  sessionId: `${host}-${process.pid}`,
  taskId,
  type: eventType as 'pre_tool_use' | 'post_tool_use' | 'completion_attempt',
  payload: { gateId, tool: host, command: 'hook', exitCode: 0 },
});
console.log(JSON.stringify(res));
process.exit(res.decision.allow === false ? 2 : 0);
