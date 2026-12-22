import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

export interface VerificationScope {
    inputs: string[];
}

export interface GateSpec {
    gateId: string;
    title: string;
    mandatory: boolean;
    dependsOn: string[];
    tool: string;
    command?: string;
    requiredArtifacts?: string[];
    verificationScope?: VerificationScope;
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

const SUPPORTED_SOURCE_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx']);
const GLOBAL_CONFIG_EXACT = new Set([
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'pnpm-lock.yaml',
    'yarn.lock',
]);

function isGlobalConfigFile(name: string): boolean {
    if (GLOBAL_CONFIG_EXACT.has(name)) return true;
    if (/^tsconfig\..+\.json$/i.test(name)) return true;
    if (/\.config\.(js|mjs|cjs|ts)$/i.test(name)) return true;
    if (/^\.env(\..+)?$/i.test(name)) return true;
    return false;
}

function normalizeRelPosix(rel: string): string {
    return rel.replace(/\\/g, '/').replace(/^\.\//, '');
}

function resolveInsideWorkspace(projectDir: string, relInput: string): { ok: true; abs: string; rel: string } | { ok: false; reason: string } {
    if (typeof relInput !== 'string' || relInput.trim().length === 0) {
        return { ok: false, reason: 'Empty scope input path' };
    }
    if (isAbsolute(relInput)) {
        return { ok: false, reason: `Absolute scope path rejected: ${relInput}` };
    }
    const rootReal = (() => {
        try { return realpathSync(resolve(projectDir)); } catch { return resolve(projectDir); }
    })();
    const candidate = resolve(rootReal, relInput);
    const relCheck = relative(rootReal, candidate);
    if (relCheck.startsWith('..') || isAbsolute(relCheck)) {
        return { ok: false, reason: `Path traversal outside workspace rejected: ${relInput}` };
    }
    if (existsSync(candidate)) {
        let realTarget: string;
        try {
            realTarget = realpathSync(candidate);
        } catch {
            return { ok: false, reason: `Unreadable realpath for scope input: ${relInput}` };
        }
        const realRel = relative(rootReal, realTarget);
        if (realRel.startsWith('..') || isAbsolute(realRel)) {
            return { ok: false, reason: `Symlink escape outside workspace rejected: ${relInput}` };
        }
        return { ok: true, abs: realTarget, rel: normalizeRelPosix(realRel) };
    }
    return { ok: true, abs: candidate, rel: normalizeRelPosix(relCheck) };
}

function extractStaticLocalImports(source: string): { ok: true; specifiers: string[] } | { ok: false; reason: string } {
    // Conservative rejection of dynamic/uncertain dependency constructs
    if (/\bimport\s*\(|\bimport\.meta\.glob\s*\(/.test(source)) {
        return { ok: false, reason: 'Unsupported dynamic import() detected' };
    }
    if (/\brequire\s*\(\s*[^'"\s)]|\brequire\s*\(\s*`/.test(source)) {
        return { ok: false, reason: 'Unsupported non-literal require() detected' };
    }
    if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(source)) {
        return { ok: false, reason: 'Unsupported dynamic code evaluation detected' };
    }
    const specifiers: string[] = [];
    const importRe = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
    const requireRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(source)) !== null) {
        if (m[1].startsWith('./') || m[1].startsWith('../')) specifiers.push(m[1]);
    }
    while ((m = requireRe.exec(source)) !== null) {
        if (m[1].startsWith('./') || m[1].startsWith('../')) specifiers.push(m[1]);
    }
    return { ok: true, specifiers };
}

export function evaluateScopedEvidence(projectDir: string, scope: VerificationScope) {
    if (!scope || typeof scope !== 'object' || !Array.isArray(scope.inputs) || scope.inputs.length === 0) {
        return { supported: false, reason: 'Invalid or empty verificationScope.inputs' };
    }

    const closure = new Map<string, string>(); // rel -> sha256 or 'MISSING'
    const queue: string[] = [];
    const visited = new Set<string>();

    for (const inp of scope.inputs) {
        const res = resolveInsideWorkspace(projectDir, inp);
        if (!res.ok) return { supported: false, reason: res.reason };
        if (!existsSync(res.abs)) {
            return { supported: false, reason: `Declared scope input missing: ${res.rel}` };
        }
        if (!statSync(res.abs).isFile()) {
            return { supported: false, reason: `Declared scope input is not a file: ${res.rel}` };
        }
        queue.push(res.rel);
    }

    const MAX_CLOSURE_FILES = 250;
    while (queue.length > 0) {
        const rel = queue.shift()!;
        if (visited.has(rel)) continue;
        visited.add(rel);
        if (visited.size > MAX_CLOSURE_FILES) {
            return { supported: false, reason: `Dependency closure exceeded safe limit (${MAX_CLOSURE_FILES} files)` };
        }
        const resolved = resolveInsideWorkspace(projectDir, rel);
        if (!resolved.ok) return { supported: false, reason: resolved.reason };
        const hash = sha256File(resolved.abs);
        if (!hash) {
            return { supported: false, reason: `Unreadable file in scope closure: ${rel}` };
        }
        closure.set(resolved.rel, hash);

        const dotIdx = resolved.rel.lastIndexOf('.');
        const ext = dotIdx >= 0 ? resolved.rel.slice(dotIdx).toLowerCase() : '';
        if (!SUPPORTED_SOURCE_EXTS.has(ext)) continue;

        let text: string;
        try {
            text = readFileSync(resolved.abs, 'utf8');
        } catch {
            return { supported: false, reason: `Failed reading source file for dependency scan: ${rel}` };
        }
        const parsed = extractStaticLocalImports(text);
        if (!parsed.ok) {
            return { supported: false, reason: `${rel}: ${parsed.reason}` };
        }
        for (const spec of parsed.specifiers) {
            const targetBase = normalizeRelPosix(join(dirname(resolved.rel), spec));
            const candidates = [
                targetBase,
                `${targetBase}.mjs`,
                `${targetBase}.js`,
                `${targetBase}.cjs`,
                `${targetBase}.ts`,
                `${targetBase}.tsx`,
                `${targetBase}.jsx`,
                normalizeRelPosix(join(targetBase, 'index.js')),
                normalizeRelPosix(join(targetBase, 'index.mjs')),
                normalizeRelPosix(join(targetBase, 'index.ts')),
            ];
            let found: string | null = null;
            for (const c of candidates) {
                const check = resolveInsideWorkspace(projectDir, c);
                if (!check.ok) return { supported: false, reason: check.reason };
                if (existsSync(check.abs) && statSync(check.abs).isFile()) {
                    found = check.rel;
                    break;
                }
            }
            if (!found) {
                return { supported: false, reason: `Unresolved local import '${spec}' in ${rel}` };
            }
            if (!visited.has(found)) queue.push(found);
        }
    }

    // Include root-level global config/manifest files deterministically
    const globalHashes: Record<string, string> = {};
    try {
        const entries = readdirSync(projectDir).sort();
        for (const entry of entries) {
            if (!isGlobalConfigFile(entry)) continue;
            const p = join(projectDir, entry);
            const h = sha256File(p);
            globalHashes[entry] = h || 'MISSING';
        }
    } catch {
        return { supported: false, reason: 'Unable to enumerate root global config files' };
    }

    const sortedClosure = Array.from(closure.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const sortedGlobals = Object.entries(globalHashes).sort((a, b) => a[0].localeCompare(b[0]));
    const payload = JSON.stringify({ closure: sortedClosure, globals: sortedGlobals });
    return {
        supported: true,
        closureFiles: sortedClosure.map(([p]) => p),
        globalConfigFiles: sortedGlobals.map(([p]) => p),
        scopedDigest: sha256Text(payload),
    };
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
        if (g.verificationScope !== undefined) {
            if (
                !g.verificationScope ||
                typeof g.verificationScope !== 'object' ||
                !Array.isArray(g.verificationScope.inputs) ||
                g.verificationScope.inputs.length === 0 ||
                g.verificationScope.inputs.some((p: any) => typeof p !== 'string' || p.trim().length === 0)
            ) {
                errors.push(`gates[${i}].verificationScope.inputs must be a non-empty array of non-empty strings`);
            }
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

export interface LoadReceiptsResult {
    receipts: any[];
    corruptLines: Array<{ lineNumber: number; error: string }>;
}

/**
 * Corruption-safe receipt loader. Never silently discards malformed or structurally
 * invalid JSONL records; preserves the original file untouched and reports diagnostics.
 */
export function loadReceiptsSafe(projectDir: string, taskId: string): LoadReceiptsResult {
    const rPath = join(contractsDir(projectDir), `${taskId}.receipts.jsonl`);
    if (!existsSync(rPath)) return { receipts: [], corruptLines: [] };
    const receipts: any[] = [];
    const corruptLines: Array<{ lineNumber: number; error: string }> = [];
    const rawLines = readFileSync(rPath, 'utf8').split(/\r?\n/);
    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (line.trim().length === 0) continue;
        try {
            const parsed = JSON.parse(line);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                corruptLines.push({ lineNumber: i + 1, error: 'Receipt record must be a JSON object' });
                continue;
            }
            if (typeof parsed.gateId !== 'string' || typeof parsed.receiptHash !== 'string') {
                corruptLines.push({ lineNumber: i + 1, error: 'Receipt record missing required gateId or receiptHash' });
                continue;
            }
            receipts.push(parsed);
        } catch (err: any) {
            corruptLines.push({ lineNumber: i + 1, error: err?.message || 'Malformed JSON line' });
        }
    }
    return { receipts, corruptLines };
}

export function loadReceipts(projectDir: string, taskId: string) {
    const rPath = join(contractsDir(projectDir), `${taskId}.receipts.jsonl`);
    if (!existsSync(rPath)) return [];
    return readFileSync(rPath, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((l) => JSON.parse(l));
}

export interface VerificationOperationRecord {
    operationId: string;
    taskId: string;
    gateId: string;
    contractHash: string | null;
    gitCommit?: string | null;
    gitDirty?: boolean | null;
    workingTreeDigest?: string | null;
    state: 'STARTED' | 'COMPLETED';
    timestamp: string;
    receiptId?: string | null;
}

function opsPath(projectDir: string, taskId: string): string {
    return join(contractsDir(projectDir), `${taskId}.ops.jsonl`);
}

export function beginVerificationOperation(projectDir: string, params: {
    taskId: string;
    gateId: string;
    contractHash?: string | null;
}): VerificationOperationRecord {
    let contractHash = params.contractHash ?? null;
    if (!contractHash) {
        try { contractHash = loadContract(projectDir, params.taskId)?.contractHash ?? null; } catch { contractHash = null; }
    }
    const gitState = getGitState(projectDir);
    const rec: VerificationOperationRecord = {
        operationId: randomUUID(),
        taskId: params.taskId,
        gateId: params.gateId,
        contractHash,
        gitCommit: gitState.gitCommit,
        gitDirty: gitState.gitDirty,
        workingTreeDigest: gitState.workingTreeDigest,
        state: 'STARTED',
        timestamp: new Date().toISOString(),
    };
    appendFileSync(opsPath(projectDir, params.taskId), JSON.stringify(rec) + '\n', 'utf8');
    return rec;
}

export function completeVerificationOperation(projectDir: string, params: {
    taskId: string;
    gateId: string;
    operationId: string;
    contractHash?: string | null;
    receiptId?: string | null;
}): VerificationOperationRecord {
    const rec: VerificationOperationRecord = {
        operationId: params.operationId,
        taskId: params.taskId,
        gateId: params.gateId,
        contractHash: params.contractHash ?? null,
        state: 'COMPLETED',
        timestamp: new Date().toISOString(),
        receiptId: params.receiptId ?? null,
    };
    appendFileSync(opsPath(projectDir, params.taskId), JSON.stringify(rec) + '\n', 'utf8');
    return rec;
}

export interface LoadOperationsResult {
    inFlight: Map<string, VerificationOperationRecord>;
    corruptLines: Array<{ lineNumber: number; error: string }>;
}

export function loadOperationsSafe(
    projectDir: string,
    taskId: string,
    validReceiptsById?: Map<string, any>
): LoadOperationsResult {
    const p = opsPath(projectDir, taskId);
    const inFlight = new Map<string, VerificationOperationRecord>();
    const corruptLines: Array<{ lineNumber: number; error: string }> = [];
    if (!existsSync(p)) return { inFlight, corruptLines };
    const completed = new Map<string, VerificationOperationRecord>();
    const started: VerificationOperationRecord[] = [];
    const rawLines = readFileSync(p, 'utf8').split(/\r?\n/);
    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (line.trim().length === 0) continue;
        try {
            const rec = JSON.parse(line);
            if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
                corruptLines.push({ lineNumber: i + 1, error: 'Operation record must be a JSON object' });
                continue;
            }
            if (typeof rec.operationId !== 'string' || typeof rec.gateId !== 'string' || (rec.state !== 'STARTED' && rec.state !== 'COMPLETED')) {
                corruptLines.push({ lineNumber: i + 1, error: 'Operation record missing required operationId, gateId, or valid state' });
                continue;
            }
            if (rec.state === 'COMPLETED') completed.set(rec.operationId, rec);
            else started.push(rec);
        } catch (err: any) {
            corruptLines.push({ lineNumber: i + 1, error: err?.message || 'Malformed operation JSON line' });
        }
    }
    for (const rec of started) {
        const comp = completed.get(rec.operationId);
        if (!comp) {
            inFlight.set(rec.gateId, rec);
            continue;
        }
        const metaOk =
            comp.gateId === rec.gateId &&
            (comp.taskId === undefined || comp.taskId === rec.taskId) &&
            (comp.contractHash === undefined || comp.contractHash === rec.contractHash);
        let receiptOk = typeof comp.receiptId === 'string' && comp.receiptId.trim().length > 0;
        if (receiptOk && validReceiptsById) {
            const r = validReceiptsById.get(comp.receiptId!);
            if (!r) {
                receiptOk = false;
            } else {
                const receiptMatchesOp =
                    r.gateId === rec.gateId &&
                    (r.taskId === undefined || r.taskId === rec.taskId) &&
                    (r.contractHash === undefined || r.contractHash === rec.contractHash) &&
                    (rec.gitCommit === undefined || r.gitCommit === undefined || r.gitCommit === rec.gitCommit) &&
                    (rec.gitDirty === undefined || r.gitDirty === undefined || r.gitDirty === rec.gitDirty) &&
                    (rec.workingTreeDigest === undefined || r.workingTreeDigest === undefined || (r.workingTreeDigest ?? null) === (rec.workingTreeDigest ?? null));
                if (!receiptMatchesOp) receiptOk = false;
            }
        }
        if (!receiptOk || !metaOk) {
            inFlight.set(rec.gateId, rec);
        }
    }
    return { inFlight, corruptLines };
}

export function getInFlightOperations(projectDir: string, taskId: string): Map<string, VerificationOperationRecord> {
    return loadOperationsSafe(projectDir, taskId).inFlight;
}

export function recordExecutionReceipt(projectDir: string, partial: any) {
    let contractHash = partial.contractHash ?? null;
    let contract: any = null;
    try {
        contract = loadContract(projectDir, partial.taskId);
        if (!contractHash) contractHash = contract?.contractHash ?? null;
    } catch {
        if (!contractHash) contractHash = null;
    }
    let scopeFields: Record<string, any> = {};
    const gate = contract?.gates?.find((g: any) => g.gateId === partial.gateId);
    if (gate?.verificationScope) {
        const evalRes = evaluateScopedEvidence(projectDir, gate.verificationScope);
        if (evalRes.supported) {
            scopeFields = {
                scopedSupported: true,
                scopedDigest: evalRes.scopedDigest,
                scopedClosure: evalRes.closureFiles,
                scopedGlobalConfigs: evalRes.globalConfigFiles,
            };
        } else {
            scopeFields = {
                scopedSupported: false,
                scopedFallbackReason: evalRes.reason,
            };
        }
    }
    const base = {
        receiptId: randomUUID(),
        workspaceCanonical: canonicalizeWorkspace(projectDir),
        contractHash,
        ...scopeFields,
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
    const { receipts, corruptLines } = loadReceiptsSafe(projectDir, taskId);
    const validReceiptsById = new Map<string, any>();
    for (const r of receipts) {
        if (typeof r.receiptId === 'string') validReceiptsById.set(r.receiptId, r);
    }
    const { inFlight, corruptLines: opsCorruptLines } = loadOperationsSafe(projectDir, taskId, validReceiptsById);
    const currentGit = getGitState(projectDir);
    const gateStates: Record<string, any> = {};
    if (corruptLines.length > 0) {
        const reason = `Corrupt receipt storage (${corruptLines.length} invalid line(s), first at line ${corruptLines[0].lineNumber}: ${corruptLines[0].error})`;
        for (const g of contract.gates) {
            gateStates[g.gateId] = {
                status: 'FAIL',
                errorCode: 'CORRUPT_RECEIPT',
                corruptionDetected: true,
                corruptLineCount: corruptLines.length,
                reason,
            };
        }
        return { contract, gateStates };
    }
    if (opsCorruptLines.length > 0) {
        const reason = `Corrupt operation log (${opsCorruptLines.length} invalid line(s), first at line ${opsCorruptLines[0].lineNumber}: ${opsCorruptLines[0].error})`;
        for (const g of contract.gates) {
            gateStates[g.gateId] = {
                status: 'FAIL',
                errorCode: 'CORRUPT_OPERATION_LOG',
                corruptionDetected: true,
                corruptLineCount: opsCorruptLines.length,
                reason,
            };
        }
        return { contract, gateStates };
    }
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
        const openOp = inFlight.get(g.gateId);
        if (openOp) {
            const latestPrev = matching.length > 0 ? matching[matching.length - 1] : null;
            gateStates[g.gateId] = {
                status: 'INTERRUPTED',
                operationId: openOp.operationId,
                ...(latestPrev?.receiptId ? { previousReceiptId: latestPrev.receiptId } : {}),
                reason: `Verification operation '${openOp.operationId}' started without completion marker`,
            };
            continue;
        }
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
        let scopeMode = 'WHOLE_PROJECT';
        let scopeFallbackReason: string | null = null;
        if (g.verificationScope) {
            const currentScope = evaluateScopedEvidence(projectDir, g.verificationScope);
            if (currentScope.supported && latest.scopedSupported === true && typeof latest.scopedDigest === 'string') {
                if (currentScope.scopedDigest !== latest.scopedDigest) {
                    gateStates[g.gateId] = {
                        status: 'STALE',
                        scopeMode: 'SCOPED_VERIFIED',
                        reason: 'Scoped source/dependency/config state changed after verification',
                        receiptId: latest.receiptId,
                    };
                    continue;
                }
                scopeMode = 'SCOPED_VERIFIED';
            } else {
                scopeFallbackReason = !currentScope.supported
                    ? currentScope.reason || 'Current scope evaluation unsupported'
                    : latest.scopedFallbackReason || 'Historical or non-scoped receipt lacks valid scopedDigest';
                if (currentGit.gitCommit !== latest.gitCommit || currentGit.gitDirty !== latest.gitDirty || currentGit.workingTreeDigest !== (latest.workingTreeDigest ?? null)) {
                    gateStates[g.gateId] = {
                        status: 'STALE',
                        scopeMode: 'WHOLE_PROJECT_FALLBACK',
                        scopeFallbackReason,
                        reason: `Source/git state changed after verification (fallback: ${scopeFallbackReason})`,
                        receiptId: latest.receiptId,
                    };
                    continue;
                }
                scopeMode = 'WHOLE_PROJECT_FALLBACK';
            }
        } else {
            if (currentGit.gitCommit !== latest.gitCommit || currentGit.gitDirty !== latest.gitDirty || currentGit.workingTreeDigest !== (latest.workingTreeDigest ?? null)) {
                gateStates[g.gateId] = { status: 'STALE', scopeMode: 'WHOLE_PROJECT', reason: 'Source/git state changed after verification', receiptId: latest.receiptId };
                continue;
            }
        }
        let artifactMismatch: string | null = null;
        for (const [rel, expectedHash] of Object.entries(latest.artifactHashes || {})) {
            if (sha256File(join(projectDir, rel)) !== expectedHash) {
                artifactMismatch = `Artifact changed after verification: ${rel}`;
                break;
            }
        }
        if (artifactMismatch) {
            gateStates[g.gateId] = { status: 'STALE', scopeMode, reason: artifactMismatch, receiptId: latest.receiptId };
            continue;
        }
        gateStates[g.gateId] = {
            status: 'PASS',
            scopeMode,
            ...(scopeFallbackReason ? { scopeFallbackReason } : {}),
            receiptId: latest.receiptId,
        };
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
