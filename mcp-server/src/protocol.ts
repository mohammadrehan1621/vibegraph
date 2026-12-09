import { randomUUID } from 'node:crypto';
import { getNextAuthorizedAction, recordExecutionReceipt, validateTaskCompletion } from './enforcement.js';

export interface VibeGraphEvent {
  protocolVersion: '1.0.0';
  eventId: string;
  host: string;
  sessionId: string;
  taskId: string;
  type: 'session_start' | 'pre_tool_use' | 'post_tool_use' | 'file_modified' | 'completion_attempt';
  timestamp: string;
  payload: Record<string, unknown>;
}

export class VibeGraphEventEngine {
  private readonly seenEvents = new Set<string>();

  constructor(private readonly projectDir: string) {}

  emit(event: Omit<VibeGraphEvent, 'protocolVersion' | 'eventId' | 'timestamp'> & { eventId?: string }): {
    accepted: boolean;
    duplicate?: boolean;
    decision: Record<string, unknown>;
  } {
    const eventId = event.eventId ?? randomUUID();
    if (this.seenEvents.has(eventId)) {
      return { accepted: false, duplicate: true, decision: { reason: 'Duplicate eventId rejected' } };
    }
    this.seenEvents.add(eventId);

    if (event.type === 'pre_tool_use') {
      const next = getNextAuthorizedAction(this.projectDir, event.taskId);
      const requestedGate = String(event.payload.gateId ?? '');
      const allow = next.authorized === true && (!requestedGate || next.gateId === requestedGate);
      return { accepted: true, decision: { allow, next } };
    }

    if (event.type === 'post_tool_use') {
      const receipt = recordExecutionReceipt(this.projectDir, {
        taskId: event.taskId,
        gateId: String(event.payload.gateId ?? 'g-1'),
        tool: String(event.payload.tool ?? 'embedded-agent'),
        command: String(event.payload.command ?? ''),
        projectDir: this.projectDir,
        gitCommit: null,
        gitDirty: null,
        timestamp: new Date().toISOString(),
        durationMs: Number(event.payload.durationMs ?? 0),
        exitCode: Number(event.payload.exitCode ?? 0),
        status: Number(event.payload.exitCode ?? 0) === 0 ? 'PASS' : 'FAIL',
        artifactHashes: {},
      });
      return { accepted: true, decision: { receiptId: receipt.receiptId, status: receipt.status } };
    }

    if (event.type === 'completion_attempt') {
      const val = validateTaskCompletion(this.projectDir, event.taskId);
      return { accepted: true, decision: val };
    }

    return { accepted: true, decision: { acknowledged: event.type } };
  }
}
