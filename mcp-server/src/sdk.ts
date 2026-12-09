import {
  computeTaskState,
  getNextAuthorizedAction,
  recordExecutionReceipt,
  registerTaskContract,
  validateTaskCompletion,
  type GateSpec,
  type TaskContract,
} from './enforcement.js';

export type HostEventType =
  | 'session_start'
  | 'pre_tool_use'
  | 'post_tool_use'
  | 'file_modified'
  | 'completion_attempt';

export interface HostAdapterCapabilities {
  hostName: string;
  version: string;
  supportsPreToolHook: boolean;
  supportsPostToolHook: boolean;
  supportsStopHook: boolean;
  knownBypassPaths: string[];
}

export interface HostAdapter {
  capabilities: HostAdapterCapabilities;
  onEvent(event: HostEventType, payload: Record<string, unknown>): Promise<{ allow: boolean; reason?: string }>;
}

export class VibeGraphClient {
  constructor(private readonly projectDir: string) {}

  registerTask(taskId: string, scope: string, mandatoryRequirements: string[], gates: GateSpec[]): TaskContract {
    return registerTaskContract({ taskId, projectDir: this.projectDir, scope, mandatoryRequirements, gates });
  }

  getState(taskId: string) {
    return computeTaskState(this.projectDir, taskId);
  }

  nextAuthorizedAction(taskId: string) {
    return getNextAuthorizedAction(this.projectDir, taskId);
  }

  recordReceipt(
    taskId: string,
    gateId: string,
    tool: string,
    command: string,
    exitCode: number,
    durationMs: number,
    artifactHashes: Record<string, string> = {}
  ) {
    return recordExecutionReceipt(this.projectDir, {
      taskId,
      gateId,
      tool,
      command,
      projectDir: this.projectDir,
      gitCommit: null,
      gitDirty: null,
      timestamp: new Date().toISOString(),
      durationMs,
      exitCode,
      status: exitCode === 0 ? 'PASS' : 'FAIL',
      artifactHashes,
    });
  }

  validateCompletion(taskId: string) {
    return validateTaskCompletion(this.projectDir, taskId);
  }
}

export { registerTaskContract, computeTaskState, getNextAuthorizedAction, validateTaskCompletion, recordExecutionReceipt };
