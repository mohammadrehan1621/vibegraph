import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export interface GateSpec {
    gateId: string;
    title: string;
    mandatory: boolean;
    dependsOn: string[];
    tool: string;
    command?: string;
    requiredArtifacts?: string[];
}

export interface TaskContract {
    taskId: string;
    projectDir: string;
    scope: string;
    mandatoryRequirements: string[];
    gates: GateSpec[];
    createdAt: string;
    contractHash: string;
}

export function canonicalizeWorkspace(dir: string): string {
    const resolved = resolve(dir);
    let real = resolved;
    try {
        real = realpathSync(resolved);
    } catch {
        real = resolved;
    }
    return process.platform === 'win32' ? real.toLowerCase() : real;
}

function sha256Text(s: string): string {
    return createHash('sha256').update(s, 'utf8').digest('hex');
}

function sha256File(p: string): string | null {
    if (!existsSync(p)) return null;
    try {
        if (!statSync(p).isFile()) return null;
        return createHash('sha256').update(readFileSync(p)).digest('hex');
    } catch {
        return null;
    }
}

export function getGitState(projectDir: string) {
    try {
        const gitCommit = execSync('git rev-parse --short HEAD', { cwd: projectDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim() || null;
        const rawDirty = execSync('git status --porcelain -uall', { cwd: projectDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
        const dirtyLines = rawDirty
            .split(/\r?\n/)
            .map((l) => l.trimEnd())
            .filter((l) => l.length > 0 && !l.slice(3).trim().startsWith('.vibegraph'));
        const dirtyOut = dirtyLines.join('\n');
        let workingTreeDigest: string | null = null;
        if (dirtyOut.length > 0) {
            let diffOut = '';
            try {
                diffOut = execSync('git diff HEAD', { cwd: projectDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
            } catch {
                try {
                    diffOut = execSync('git diff', { cwd: projectDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
                } catch {
                    diffOut = '';
                }
            }
            const untrackedHashes = dirtyOut
                .split(/\r?\n/)
                .filter((l) => l.startsWith('?? '))
                .map((l) => {
                    const rel = l.slice(3).trim();
                    return `${rel}:${sha256File(join(projectDir, rel))}`;
                })
                .join('\n');
            workingTreeDigest = sha256Text(`${dirtyOut}\n---\n${diffOut}\n---\n${untrackedHashes}`);
        }
        return { gitCommit, gitDirty: dirtyOut.length > 0, workingTreeDigest, verifiable: true };
    } catch (err: any) {
        return { gitCommit: null, gitDirty: null, workingTreeDigest: null, verifiable: false, reason: err?.message || 'Git state unavailable' };
    }
}

function contractsDir(projectDir: string): string {
    const dir = join(projectDir, '.vibegraph', 'contracts');
    mkdirSync(dir, { recursive: true });
    return dir;
}

const SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/;

export function getContractValidationErrors(input: any): string[] {
    const errors: string[] = [];
    if (!input || typeof input !== 'object') {
        return ['Contract must be an object'];
    }
    if (typeof input.taskId !== 'string' || input.taskId.trim().length === 0) {
        errors.push('taskId must be a non-empty string');
    } else if (!SAFE_ID_RE.test(input.taskId) || input.taskId === '.' || input.taskId === '..') {
        errors.push(`taskId '${input.taskId}' contains unsafe or invalid characters`);
    }
    if (typeof input.projectDir !== 'string' || input.projectDir.trim().length === 0) {
        errors.push('projectDir must be a non-empty string');
    }
    if (typeof input.scope !== 'string' || input.scope.trim().length === 0) {
        errors.push('scope must be a non-empty string');
    }
    if (
        !Array.isArray(input.mandatoryRequirements) ||
        input.mandatoryRequirements.length === 0 ||
        input.mandatoryRequirements.some((r: any) => typeof r !== 'string' || r.trim().length === 0)
    ) {
        errors.push('mandatoryRequirements must be a non-empty array of non-empty strings');
    }
    if (!Array.isArray(input.gates) || input.gates.length === 0) {
        errors.push('gates must be a non-empty array');
        return errors;
    }
    if (!input.gates.some((g: any) => g && g.mandatory === true)) {
        errors.push('gates must include at least one mandatory verification gate');
    }

    const gateIds = new Set<string>();
    for (let i = 0; i < input.gates.length; i++) {
        const g = input.gates[i];
        if (!g || typeof g !== 'object') {
            errors.push(`gates[${i}] must be an object`);
            continue;
        }
        if (typeof g.gateId !== 'string' || g.gateId.trim().length === 0) {
            errors.push(`gates[${i}].gateId must be a non-empty string`);
        } else if (!SAFE_ID_RE.test(g.gateId) || g.gateId === '.' || g.gateId === '..') {
            errors.push(`gates[${i}].gateId '${g.gateId}' contains unsafe or invalid characters`);
        } else if (gateIds.has(g.gateId)) {
            errors.push(`Duplicate gateId '${g.gateId}'`);
        } else {
            gateIds.add(g.gateId);
        }
        if (typeof g.title !== 'string' || g.title.trim().length === 0) {
            errors.push(`gates[${i}].title must be a non-empty string`);
        }
        if (typeof g.tool !== 'string' || g.tool.trim().length === 0) {
            errors.push(`gates[${i}].tool must be a non-empty string`);
        } else if (g.command !== undefined && (typeof g.command !== 'string' || g.command.trim().length === 0)) {
            errors.push(`gates[${i}].command must be a non-empty string for tool '${g.tool}'`);
        }
        if (!Array.isArray(g.dependsOn)) {
            errors.push(`gates[${i}].dependsOn must be an array`);
        }
    }

    const adj = new Map<string, string[]>();
    for (const g of input.gates) {
        if (!g || typeof g.gateId !== 'string' || !Array.isArray(g.dependsOn)) continue;
        const seenDeps = new Set<string>();
        const deps: string[] = [];
        for (const dep of g.dependsOn) {
            if (typeof dep !== 'string' || dep.trim().length === 0) {
                errors.push(`Gate '${g.gateId}' has empty dependency reference`);
                continue;
            }
            if (dep === g.gateId) {
                errors.push(`Gate '${g.gateId}' cannot depend on itself`);
                continue;
            }
            if (seenDeps.has(dep)) {
                errors.push(`Gate '${g.gateId}' has duplicate dependency '${dep}'`);
                continue;
            }
            seenDeps.add(dep);
            if (!gateIds.has(dep)) {
                errors.push(`Gate '${g.gateId}' depends on unknown gate '${dep}'`);
            } else {
                deps.push(dep);
            }
        }
        adj.set(g.gateId, deps);
    }

    const visitState = new Map<string, 'visiting' | 'visited'>();
    const hasCycle = (id: string): boolean => {
        const st = visitState.get(id);
        if (st === 'visiting') return true;
        if (st === 'visited') return false;
        visitState.set(id, 'visiting');
        for (const dep of adj.get(id) || []) {
            if (hasCycle(dep)) return true;
        }
        visitState.set(id, 'visited');
        return false;
    };
    for (const id of adj.keys()) {
        if (hasCycle(id)) {
            errors.push(`Dependency cycle detected involving gate '${id}'`);
            break;
        }
    }

    return errors;
}

export function assertValidContract(input: any) {
    const errors = getContractValidationErrors(input);
    if (errors.length > 0) {
        throw new Error(`Invalid task contract: ${errors.join('; ')}`);
    }
}

export function registerTaskContract(input: any) {
    assertValidContract(input);
    const dir = contractsDir(input.projectDir);
    const cPath = join(dir, `${input.taskId}.contract.json`);
    const existing = existsSync(cPath) ? JSON.parse(readFileSync(cPath, 'utf8')) : null;
    if (existing && !input.allowScopeShrink) {
        const oldMandatory = new Set((existing.gates || []).filter((g: any) => g.mandatory).map((g: any) => g.gateId));
        const newGates = new Set((input.gates || []).map((g: any) => g.gateId));
        for (const req of oldMandatory) {
            if (!newGates.has(req)) {
                throw new Error(`Contract scope shrink rejected: mandatory gate '${req}' removed without allowScopeShrink`);
            }
        }
    }
    const base = {
        taskId: input.taskId,
        projectDir: input.projectDir,
        scope: input.scope,
        mandatoryRequirements: input.mandatoryRequirements,
        gates: input.gates,
        createdAt: new Date().toISOString(),
    };
    const contract = { ...base, contractHash: sha256Text(JSON.stringify(base)) };
    writeFileSync(cPath, JSON.stringify(contract, null, 2), 'utf8');
    return contract;
}

export function loadContract(projectDir: string, taskId: string) {
    const cPath = join(contractsDir(projectDir), `${taskId}.contract.json`);
    if (!existsSync(cPath)) throw new Error(`Task contract not found: ${taskId}`);
    return JSON.parse(readFileSync(cPath, 'utf8'));
}

export function loadReceipts(projectDir: string, taskId: string) {
    const rPath = join(contractsDir(projectDir), `${taskId}.receipts.jsonl`);
    if (!existsSync(rPath)) return [];
    return readFileSync(rPath, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((l) => JSON.parse(l));
}

export function recordExecutionReceipt(projectDir: string, partial: any) {
    let contractHash = partial.contractHash ?? null;
    if (!contractHash) {
        try {
            contractHash = loadContract(projectDir, partial.taskId)?.contractHash ?? null;
        } catch {
            contractHash = null;
        }
    }
    const base = {
        receiptId: randomUUID(),
        workspaceCanonical: canonicalizeWorkspace(projectDir),
        contractHash,
        ...partial,
    };
    const receipt = { ...base, receiptHash: sha256Text(JSON.stringify(base)) };
    const rPath = join(contractsDir(projectDir), `${partial.taskId}.receipts.jsonl`);
    appendFileSync(rPath, JSON.stringify(receipt) + '\n', 'utf8');
    return receipt;
}

export function computeTaskState(projectDir: string, taskId: string) {
    if (typeof taskId !== 'string' || !SAFE_ID_RE.test(taskId) || taskId === '.' || taskId === '..') {
        throw new Error(`Invalid taskId: '${taskId}'`);
    }
    const contract = loadContract(projectDir, taskId);
    const receipts = loadReceipts(projectDir, taskId);
    const currentGit = getGitState(projectDir);
    const gateStates: Record<string, any> = {};
    const seenReceiptIds = new Set<string>();
    const dedupedReceipts: any[] = [];
    for (const r of receipts) {
        if (r.receiptId && seenReceiptIds.has(r.receiptId)) continue;
        if (r.receiptId) seenReceiptIds.add(r.receiptId);
        dedupedReceipts.push(r);
    }
    const expectedWorkspace = canonicalizeWorkspace(projectDir);
    for (const g of contract.gates) {
        const matching = dedupedReceipts.filter((r) => r.gateId === g.gateId);
        if (matching.length === 0) {
            gateStates[g.gateId] = { status: 'NOT_TESTED' };
            continue;
        }
        const latest = matching[matching.length - 1];
        const { receiptHash, ...rest } = latest;
        if (sha256Text(JSON.stringify(rest)) !== receiptHash) {
            gateStates[g.gateId] = { status: 'FAIL', reason: 'Tampered or synthetic receipt hash mismatch' };
            continue;
        }
        if (latest.workspaceCanonical !== expectedWorkspace) {
            gateStates[g.gateId] = { status: 'FAIL', reason: 'Workspace binding mismatch (cross-workspace or relocated receipt)', receiptId: latest.receiptId };
            continue;
        }
        if (latest.contractHash !== contract.contractHash) {
            gateStates[g.gateId] = { status: 'STALE', reason: 'Contract revision mismatch (contractHash changed)', receiptId: latest.receiptId };
            continue;
        }
        if (typeof g.command === 'string' && g.command.trim().length > 0 && latest.command !== g.command) {
            gateStates[g.gateId] = { status: 'FAIL', reason: 'Command mismatch: receipt command does not match registered contract gate command', receiptId: latest.receiptId };
            continue;
        }
        if (latest.status === 'FAIL') {
            gateStates[g.gateId] = { status: 'FAIL', reason: `Command exited with ${latest.exitCode}`, receiptId: latest.receiptId };
            continue;
        }
        if (currentGit.verifiable !== true || latest.verifiable !== true) {
            gateStates[g.gateId] = { status: 'FAIL', reason: `Source-state unverifiable: ${currentGit.reason || latest.reason || 'non-git or inaccessible'}`, receiptId: latest.receiptId };
            continue;
        }
        if (currentGit.gitCommit !== latest.gitCommit || currentGit.gitDirty !== latest.gitDirty || currentGit.workingTreeDigest !== (latest.workingTreeDigest ?? null)) {
            gateStates[g.gateId] = { status: 'STALE', reason: 'Source/git state changed after verification', receiptId: latest.receiptId };
            continue;
        }
        let artifactMismatch: string | null = null;
        for (const [rel, expectedHash] of Object.entries(latest.artifactHashes || {})) {
            if (sha256File(join(projectDir, rel)) !== expectedHash) {
                artifactMismatch = `Artifact changed after verification: ${rel}`;
                break;
            }
        }
        if (artifactMismatch) {
            gateStates[g.gateId] = { status: 'STALE', reason: artifactMismatch, receiptId: latest.receiptId };
            continue;
        }
        gateStates[g.gateId] = { status: 'PASS', receiptId: latest.receiptId };
    }
    return { contract, gateStates };
}

export function getNextAuthorizedAction(projectDir: string, taskId: string) {
    const { contract, gateStates } = computeTaskState(projectDir, taskId);
    for (const g of contract.gates) {
        const st = gateStates[g.gateId];
        if (st.status === 'PASS') continue;
        const blockedBy = (g.dependsOn || []).filter((dep: string) => gateStates[dep]?.status !== 'PASS');
        if (blockedBy.length > 0) {
            return {
                authorized: false,
                status: 'BLOCKED',
                gateId: g.gateId,
                reason: `Gate '${g.gateId}' blocked by unmet dependencies: ${blockedBy.join(', ')}`,
                blockedBy,
            };
        }
        return {
            authorized: true,
            status: 'AUTHORIZED',
            gateId: g.gateId,
            title: g.title,
            tool: g.tool,
            command: g.command,
            requiredArtifacts: g.requiredArtifacts,
            reason: st.status === 'NOT_TESTED' ? 'Ready for execution' : `Re-verification required (${st.status}: ${st.reason || ''})`,
        };
    }
    return { authorized: true, status: 'COMPLETE', reason: 'All contract gates verified PASS' };
}

export function validateTaskCompletion(projectDir: string, taskId: string) {
    const { contract, gateStates } = computeTaskState(projectDir, taskId);
    const contractErrors = getContractValidationErrors(contract);
    if (contractErrors.length > 0) {
        return {
            completionStatus: 'FAILED',
            reasons: contractErrors.map((e) => `Invalid contract: ${e}`),
            gateStates,
        };
    }
    const reasons: string[] = [];
    let hasFail = false;
    let hasIncomplete = false;
    for (const g of contract.gates) {
        if (!g.mandatory) continue;
        const st = gateStates[g.gateId];
        if (st.status === 'PASS') continue;
        if (st.status === 'FAIL') {
            hasFail = true;
            reasons.push(`Mandatory gate '${g.gateId}' FAILED: ${st.reason || 'unknown'}`);
        } else {
            hasIncomplete = true;
            reasons.push(`Mandatory gate '${g.gateId}' is ${st.status}${st.reason ? `: ${st.reason}` : ''}`);
        }
    }
    const completionStatus = hasFail ? 'FAILED' : hasIncomplete ? 'INCOMPLETE' : 'VERIFIED_COMPLETE';
    return { completionStatus, reasons, gateStates };
}
