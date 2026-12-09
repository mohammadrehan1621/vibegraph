import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { canonicalizeWorkspace, getNextAuthorizedAction, validateTaskCompletion } from './enforcement.js';

function resolveCanonicalTarget(targetPath: string): string {
    let cur = resolve(targetPath);
    const tail: string[] = [];
    while (!existsSync(cur)) {
        const parent = dirname(cur);
        if (parent === cur) break;
        tail.unshift(cur.slice(parent.length).replace(/^[/\\]+/, ''));
        cur = parent;
    }
    let realBase = cur;
    try {
        realBase = realpathSync(cur);
    } catch {
        realBase = cur;
    }
    const combined = tail.length > 0 ? join(realBase, ...tail) : realBase;
    return process.platform === 'win32' ? combined.toLowerCase() : combined;
}

function readStdin(): string {
    try {
        return readFileSync(0, 'utf8');
    } catch {
        return '';
    }
}

function resolveWorkspace(payload: any): string | null {
    const candidate = payload.cwd || (Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : undefined);
    if (!candidate || candidate.includes('plugins\\vibegraph') || candidate.includes('plugins/vibegraph')) {
        return null;
    }
    return existsSync(candidate) ? candidate : null;
}

function resolveMode(workspace: string | null): string {
    const envMode = process.env.VIBEGRAPH_HOOK_MODE?.toUpperCase();
    if (envMode === 'DISABLED' || envMode === 'OBSERVATION' || envMode === 'ENFORCEMENT') return envMode;
    if (workspace) {
        const modeFile = join(workspace, '.vibegraph', 'hook-mode.json');
        if (existsSync(modeFile)) {
            try {
                const m = JSON.parse(readFileSync(modeFile, 'utf8')).mode?.toUpperCase();
                if (m === 'DISABLED' || m === 'OBSERVATION' || m === 'ENFORCEMENT') return m;
            } catch {
                // ignore malformed mode file
            }
        }
    }
    return 'OBSERVATION';
}

function findActiveTaskId(workspaceDir: string, conversationId?: string): string | null {
    if (!conversationId) return null;
    const contractsDir = join(workspaceDir, '.vibegraph', 'contracts');
    return existsSync(join(contractsDir, `${conversationId}.contract.json`)) ? conversationId : null;
}

const raw = readStdin().trim();
let payload: any = {};
if (raw) {
    try {
        payload = JSON.parse(raw);
    } catch {
        payload = {};
    }
}

const MAX_STOP_CONTINUATIONS = 3;

function shouldAllowStopTermination(p: any): boolean {
    const termReason = String(p?.terminationReason || '').toUpperCase();
    if (
        termReason === 'USER_CANCELED' ||
        termReason === 'ERROR' ||
        termReason === 'EXECUTION_ERROR' ||
        termReason === 'HOST_LIMIT' ||
        termReason === 'MAX_EXECUTIONS' ||
        termReason === 'TIMEOUT' ||
        termReason === 'ABORTED'
    ) {
        return true;
    }
    if (p?.continuationActive === true && typeof p?.executionNum === 'number' && p.executionNum >= MAX_STOP_CONTINUATIONS) {
        return true;
    }
    if (typeof p?.executionNum === 'number' && p.executionNum >= MAX_STOP_CONTINUATIONS) {
        return true;
    }
    return false;
}

function emitResponse(event: string, allow: boolean, reason?: string): never {
    if (event === 'PreToolUse') {
        console.log(JSON.stringify(allow ? { decision: 'allow' } : { decision: 'deny', reason: reason || 'Denied by VibeGraph' }));
    } else if (event === 'Stop') {
        console.log(JSON.stringify(allow ? { decision: 'allow' } : { decision: 'continue', reason: reason || 'Mandatory verification remains incomplete' }));
    } else {
        console.log('{}');
    }
    process.exit(0);
}

const workspace = resolveWorkspace(payload);
const mode = resolveMode(workspace);
const event = process.argv[2] || payload.hookEventName || '';
if (mode === 'DISABLED' || !workspace) {
    emitResponse(event, true);
}

const taskId = findActiveTaskId(workspace, payload.conversationId);
let decision = 'allow';
let reason = taskId ? 'authorized' : 'unmanaged_conversation';

if (taskId && workspace) {
    if (event === 'Stop') {
        if (shouldAllowStopTermination(payload)) {
            decision = 'allow';
            reason = `stop_termination_permitted:${payload?.terminationReason || (payload?.continuationActive ? 'continuation_limit' : 'execution_limit')}`;
        } else {
            const val = validateTaskCompletion(workspace, taskId);
            if (val.completionStatus !== 'VERIFIED_COMPLETE') {
                decision = 'deny';
                reason = `VibeGraph Stop Gate (${val.completionStatus}): ${val.reasons.join('; ')}`;
            }
        }
    } else if (event === 'PreToolUse' || event === 'PreInvocation') {
        const next: any = getNextAuthorizedAction(workspace, taskId);
        const rawToolName = payload.toolCall?.name || payload.toolName || payload.tool_name || '';
        const rawToolInput = payload.toolCall?.args || payload.toolInput || payload.tool_input || payload.arguments || {};
        let toolName = rawToolName;
        let toolInput = rawToolInput;
        if (rawToolName === 'call_mcp_tool') {
            const serverName = rawToolInput.ServerName || '';
            const innerTool = rawToolInput.ToolName || '';
            const innerArgs = rawToolInput.Arguments || {};
            if (serverName === 'vibegraph_vibegraph' && innerTool) {
                toolName = innerTool;
                toolInput = innerArgs;
            } else {
                toolName = `mcp:${serverName}:${innerTool}`;
                toolInput = innerArgs;
            }
        }
        const diagnosticTools = new Set(['read_file', 'get_task_state', 'get_next_authorized_action', 'list_resources', 'read_resource', 'validate_task_completion']);
        let actionAllowed = false;
        if (diagnosticTools.has(toolName)) {
            actionAllowed = true;
            reason = 'authorized_diagnostic';
        } else if (next.status === 'COMPLETE') {
            actionAllowed = true;
            reason = 'task_complete';
        } else if (toolName === 'run_gate_check') {
            const expectedGate = next.gateId || next.blockedGateId;
            if (toolInput.gateId && expectedGate && toolInput.gateId === expectedGate) {
                actionAllowed = true;
                reason = next.status === 'BLOCKED' ? 'authorized_gate_retry' : 'authorized_gate_execution';
            }
        } else if ((toolName === 'write_file' || toolName === 'edit_file') && (toolInput.Path || toolInput.path)) {
            const targetRaw = toolInput.Path || toolInput.path;
            const targetCanon = resolveCanonicalTarget(targetRaw);
            const wsCanon = canonicalizeWorkspace(workspace);
            const rel = relative(wsCanon, targetCanon);
            const inWorkspace = rel !== '' && !rel.startsWith('..') && !rel.includes(':\\') && !rel.startsWith('/');
            const targetNorm = targetCanon.replace(/\\/g, '/');
            const inContracts = targetNorm.includes('/.vibegraph/');
            if (inWorkspace && !inContracts) {
                const allowedArtifacts = Array.isArray(next.requiredArtifacts) ? next.requiredArtifacts : (Array.isArray(next.missingArtifacts) ? next.missingArtifacts : []);
                if (allowedArtifacts.length > 0) {
                    if (allowedArtifacts.some((a: string) => targetNorm.endsWith('/' + a.replace(/\\/g, '/').toLowerCase()))) {
                        actionAllowed = true;
                        reason = 'authorized_scoped_artifact_edit';
                    }
                }
            }
        }
        if (!actionAllowed) {
            decision = 'deny';
            reason = `VibeGraph Action Denied (${next.status}): ${toolName} not authorized`;
        }
    }
}

try {
    const vgDir = join(workspace, '.vibegraph');
    mkdirSync(vgDir, { recursive: true });
    appendFileSync(join(vgDir, 'hook-events.jsonl'), JSON.stringify({ timestamp: new Date().toISOString(), mode, event, conversationId: payload.conversationId ?? null, taskId, decision, reason }) + '\n', 'utf8');
} catch {
    // never crash hook on log write
}

if (mode === 'ENFORCEMENT' && decision === 'deny') {
    emitResponse(event, false, reason);
}
emitResponse(event, true);
