import { createHash } from 'node:crypto';
import { CanonicalDependencyGraph, analyzeDependencyImpact } from './dependency-graph.js';
import { computeTaskState, getGitState } from './enforcement.js';

export type KnownEvidenceState = 'PASS' | 'FAIL' | 'STALE' | 'MISSING' | 'NOT_TESTED';

export type PlannedAction =
    | 'PRESERVE_EXISTING_EVIDENCE'
    | 'TARGETED_REQUALIFICATION'
    | 'ADDITIONAL_VERIFICATION'
    | 'CONSERVATIVE_FALLBACK';

export interface VerificationObligation {
    gateId: string;
    mandatory: boolean;
    isNew?: boolean;
}

export interface PlanItem {
    gateId: string;
    mandatory: boolean;
    evidenceState: string;
    action: PlannedAction;
    reason: string;
}

export type EvidenceAuthority = 'CALLER_DECLARED' | 'STAGE_5_1_AUTHORITATIVE';

export interface VerificationPlan {
    advisoryOnly: true;
    bound: boolean;
    evidenceAuthority: EvidenceAuthority;
    planDigest: string;
    graphDigest: string;
    contractHash: string | null;
    engineeringStateDigest: string | null;
    evidenceStateDigest: string;
    obligationDigest: string;
    changeSetDigest: string;
    conservativeFallbackGlobal: boolean;
    fallbackReasons: string[];
    items: PlanItem[];
    summary: {
        totalObligations: number;
        preserveCount: number;
        executeCount: number;
        conservativeCount: number;
    };
}

export interface VerificationPlanInput {
    obligations: VerificationObligation[];
    evidenceStates: Record<string, unknown>;
    receiptIds?: Record<string, string | null | undefined>;
    graph: CanonicalDependencyGraph;
    changedNodes: string[];
    contractHash?: string | null;
    contractChanged?: boolean;
    engineeringStateDigest?: string | null;
    evidenceAuthority?: EvidenceAuthority;
}

const KNOWN_EVIDENCE_STATES = new Set<string>(['PASS', 'FAIL', 'STALE', 'MISSING', 'NOT_TESTED']);

function sha256Text(s: string): string {
    return createHash('sha256').update(s, 'utf8').digest('hex');
}

function cmp(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Deterministic, advisory-only adaptive verification planner.
 * Never constitutes verification evidence or authorizes completion.
 */
export function buildVerificationPlan(input: VerificationPlanInput): VerificationPlan {
    if (!input || typeof input !== 'object') {
        throw new Error('Invalid verification plan input: must be an object');
    }
    if (!Array.isArray(input.obligations) || input.obligations.length === 0) {
        throw new Error('Invalid verification plan input: obligations must be a non-empty array');
    }
    if (!input.evidenceStates || typeof input.evidenceStates !== 'object' || Array.isArray(input.evidenceStates)) {
        throw new Error('Invalid verification plan input: evidenceStates must be an object');
    }
    if (!Array.isArray(input.changedNodes)) {
        throw new Error('Invalid verification plan input: changedNodes must be an array');
    }

    const seenIds = new Set<string>();
    const canonicalObligations: Array<{ gateId: string; mandatory: boolean; isNew: boolean }> = [];
    for (const ob of input.obligations) {
        if (!ob || typeof ob.gateId !== 'string' || ob.gateId.trim().length === 0) {
            throw new Error('Invalid obligation: gateId must be a non-empty string');
        }
        if (typeof ob.mandatory !== 'boolean') {
            throw new Error(`Invalid obligation '${ob.gateId}': mandatory must be a boolean`);
        }
        if (seenIds.has(ob.gateId)) {
            throw new Error(`Duplicate obligation gateId '${ob.gateId}'`);
        }
        seenIds.add(ob.gateId);
        canonicalObligations.push({
            gateId: ob.gateId,
            mandatory: ob.mandatory,
            isNew: Boolean(ob.isNew),
        });
    }
    canonicalObligations.sort((a, b) => cmp(a.gateId, b.gateId));

    const canonicalChanged = Array.from(new Set(input.changedNodes)).sort(cmp);
    const impacted = new Map<string, { mode: 'TARGETED_REQUALIFICATION' | 'CONSERVATIVE_FALLBACK'; path: string[] }>();
    let globalFallback = Boolean(input.contractChanged);
    const fallbackReasons: string[] = [];
    if (input.contractChanged) {
        fallbackReasons.push('contract_or_requirement_changed');
    }

    // B53-IR-004: Always verify graph integrity independently of whether changedNodes is empty
    const recomputedGraphDigest = (() => {
        try {
            if (!input.graph || !Array.isArray(input.graph.nodes) || !Array.isArray(input.graph.edges)) {
                return null;
            }
            return sha256Text(JSON.stringify({ nodes: input.graph.nodes, edges: input.graph.edges }));
        } catch {
            return null;
        }
    })();
    const graphValid = recomputedGraphDigest !== null && recomputedGraphDigest === input.graph.graphDigest;
    if (!graphValid) {
        globalFallback = true;
        fallbackReasons.push('graph_digest_mismatch_or_malformed');
    }

    if (graphValid) {
        for (const nodeId of canonicalChanged) {
            const impact = analyzeDependencyImpact(input.graph, nodeId);
            if (impact.conservativeFallback) {
                globalFallback = true;
                fallbackReasons.push(`${nodeId}:${impact.status}`);
                continue;
            }
            for (const g of impact.affectedGates) {
                const prev = impacted.get(g.id);
                const mode: 'TARGETED_REQUALIFICATION' | 'CONSERVATIVE_FALLBACK' =
                    g.uncertain ? 'CONSERVATIVE_FALLBACK' : 'TARGETED_REQUALIFICATION';
                if (!prev || mode === 'CONSERVATIVE_FALLBACK') {
                    impacted.set(g.id, { mode, path: g.path });
                }
            }
        }
    }

    const evidenceAuthority: EvidenceAuthority =
        input.evidenceAuthority === 'STAGE_5_1_AUTHORITATIVE' ? 'STAGE_5_1_AUTHORITATIVE' : 'CALLER_DECLARED';

    const items: PlanItem[] = canonicalObligations.map((ob) => {
        const rawEv = Object.prototype.hasOwnProperty.call(input.evidenceStates, ob.gateId)
            ? input.evidenceStates[ob.gateId]
            : 'MISSING';
        const isKnown = typeof rawEv === 'string' && KNOWN_EVIDENCE_STATES.has(rawEv);
        const evLabel = isKnown ? (rawEv as KnownEvidenceState) : 'UNKNOWN_OR_INVALID';

        if (ob.isNew) {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: 'ADDITIONAL_VERIFICATION' as const,
                reason: 'new_obligation',
            });
        }
        if (!isKnown) {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: 'CONSERVATIVE_FALLBACK' as const,
                reason: 'unsupported_or_malformed_evidence_state',
            });
        }
        if (globalFallback) {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: 'CONSERVATIVE_FALLBACK' as const,
                reason: fallbackReasons.join('; '),
            });
        }
        if (evLabel === 'MISSING' || evLabel === 'NOT_TESTED' || evLabel === 'STALE' || evLabel === 'FAIL') {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: 'TARGETED_REQUALIFICATION' as const,
                reason: `evidence_${evLabel.toLowerCase()}`,
            });
        }
        // C53-IR-002: Caller-declared PASS labels alone must not authorize preservation
        if (evidenceAuthority !== 'STAGE_5_1_AUTHORITATIVE') {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: 'CONSERVATIVE_FALLBACK' as const,
                reason: 'caller_declared_evidence_cannot_authorize_preservation',
            });
        }
        // D53-IR-002: Valid receiptId required for authoritative preservation
        const recId = input.receiptIds && typeof input.receiptIds === 'object' ? input.receiptIds[ob.gateId] : undefined;
        if (!isNonEmptyString(recId)) {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: 'CONSERVATIVE_FALLBACK' as const,
                reason: 'missing_receipt_id_for_authoritative_preservation',
            });
        }
        const imp = impacted.get(ob.gateId);
        if (imp) {
            return Object.freeze({
                gateId: ob.gateId,
                mandatory: ob.mandatory,
                evidenceState: evLabel,
                action: imp.mode,
                reason: `impact:${imp.path.join('->')}`,
            });
        }
        return Object.freeze({
            gateId: ob.gateId,
            mandatory: ob.mandatory,
            evidenceState: evLabel,
            action: 'PRESERVE_EXISTING_EVIDENCE' as const,
            reason: 'valid_receipt_and_no_declared_impact',
        });
    });

    const preserveCount = items.filter((i) => i.action === 'PRESERVE_EXISTING_EVIDENCE').length;
    const conservativeCount = items.filter((i) => i.action === 'CONSERVATIVE_FALLBACK').length;
    const contractHash = typeof input.contractHash === 'string' && input.contractHash.trim().length > 0 ? input.contractHash : null;
    const engineeringStateDigest =
        typeof input.engineeringStateDigest === 'string' && input.engineeringStateDigest.trim().length > 0
            ? input.engineeringStateDigest
            : null;
    const bound = contractHash !== null && engineeringStateDigest !== null;

    // C53-IR-003: Include optional receiptIds in evidenceStateDigest so receipt replacement invalidates plan currency
    const receiptMap = input.receiptIds && typeof input.receiptIds === 'object' ? input.receiptIds : {};
    const evidenceStateDigest = sha256Text(
        JSON.stringify(
            items.map((i) => [
                i.gateId,
                i.evidenceState,
                typeof receiptMap[i.gateId] === 'string' ? receiptMap[i.gateId] : null,
            ])
        )
    );
    const obligationDigest = sha256Text(JSON.stringify(canonicalObligations));
    const changeSetDigest = sha256Text(JSON.stringify(canonicalChanged));

    const payload = JSON.stringify({
        bound,
        evidenceAuthority,
        graphDigest: input.graph.graphDigest,
        contractHash,
        engineeringStateDigest,
        evidenceStateDigest,
        obligationDigest,
        changeSetDigest,
        conservativeFallbackGlobal: globalFallback,
        fallbackReasons: [...fallbackReasons].sort(cmp),
        items,
    });

    Object.freeze(fallbackReasons);
    Object.freeze(items);

    return Object.freeze({
        advisoryOnly: true,
        bound,
        evidenceAuthority,
        planDigest: sha256Text(payload),
        graphDigest: input.graph.graphDigest,
        contractHash,
        engineeringStateDigest,
        evidenceStateDigest,
        obligationDigest,
        changeSetDigest,
        conservativeFallbackGlobal: globalFallback,
        fallbackReasons,
        items,
        summary: Object.freeze({
            totalObligations: items.length,
            preserveCount,
            executeCount: items.length - preserveCount,
            conservativeCount,
        }),
    });
}

function isNonEmptyString(v: unknown): v is string {
    return typeof v === 'string' && v.trim().length > 0;
}

/**
 * C53-IR-001: Checks whether a previously generated plan is fully bound and ALL SIX
 * required identities are present, non-empty strings matching the current state.
 */
export function isPlanCurrent(
    plan: VerificationPlan,
    current: {
        graphDigest?: string | null;
        contractHash?: string | null;
        engineeringStateDigest?: string | null;
        evidenceStateDigest?: string | null;
        obligationDigest?: string | null;
        changeSetDigest?: string | null;
    }
): boolean {
    if (!plan.bound) return false;
    if (!current || typeof current !== 'object') return false;
    if (!isNonEmptyString(current.graphDigest) || plan.graphDigest !== current.graphDigest) return false;
    if (!isNonEmptyString(current.contractHash) || plan.contractHash !== current.contractHash) return false;
    if (!isNonEmptyString(current.engineeringStateDigest) || plan.engineeringStateDigest !== current.engineeringStateDigest) return false;
    if (!isNonEmptyString(current.evidenceStateDigest) || plan.evidenceStateDigest !== current.evidenceStateDigest) return false;
    if (!isNonEmptyString(current.obligationDigest) || plan.obligationDigest !== current.obligationDigest) return false;
    if (!isNonEmptyString(current.changeSetDigest) || plan.changeSetDigest !== current.changeSetDigest) return false;
    return true;
}

/**
 * D53-IR-001: Minimal supported authoritative integration path.
 * Obtains actual Stage 5.1 contract, evidence validity, receipt IDs, and Git state
 * directly from enforcement.ts rather than trusting caller-declared labels.
 * Advisory only; does not claim protection against compromised in-process callers.
 */
export function buildVerificationPlanFromTaskState(params: {
    projectDir: string;
    taskId: string;
    graph: CanonicalDependencyGraph;
    changedNodes: string[];
    contractChanged?: boolean;
}): VerificationPlan {
    const { contract, gateStates } = computeTaskState(params.projectDir, params.taskId);
    const gitState = getGitState(params.projectDir);
    const obligations: VerificationObligation[] = (contract.gates || []).map((g: any) => ({
        gateId: g.gateId,
        mandatory: Boolean(g.mandatory),
    }));
    const evidenceStates: Record<string, unknown> = {};
    const receiptIds: Record<string, string | null> = {};
    for (const ob of obligations) {
        const st = gateStates[ob.gateId];
        evidenceStates[ob.gateId] = st ? st.status : 'MISSING';
        receiptIds[ob.gateId] = st && typeof st.receiptId === 'string' ? st.receiptId : null;
    }
    const engineeringStateDigest = gitState.verifiable
        ? sha256Text(JSON.stringify({ gitCommit: gitState.gitCommit, gitDirty: gitState.gitDirty, workingTreeDigest: gitState.workingTreeDigest }))
        : null;

    return buildVerificationPlan({
        obligations,
        evidenceStates,
        receiptIds,
        graph: params.graph,
        changedNodes: params.changedNodes,
        contractHash: contract.contractHash,
        contractChanged: params.contractChanged,
        engineeringStateDigest,
        evidenceAuthority: 'STAGE_5_1_AUTHORITATIVE',
    });
}
