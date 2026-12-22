import { createHash } from 'node:crypto';

export type NodeKind =
    | 'requirement'
    | 'verification_gate'
    | 'source_file'
    | 'documentation'
    | 'config'
    | 'uncertain_boundary';

export type EdgeType =
    | 'verified_by'
    | 'covers'
    | 'imports'
    | 'dynamic_import'
    | 'configured_by'
    | 'depends_on';

export type EdgeCertainty = 'CERTAIN' | 'UNCERTAIN';

export interface GraphNode {
    id: string;
    kind: NodeKind;
}

/**
 * Directed edge: `from` depends on `to`.
 * Reverse impact traversal walks from `to` -> `from`.
 */
export interface GraphEdge {
    from: string;
    to: string;
    type: EdgeType;
    certainty: EdgeCertainty;
}

export interface CanonicalDependencyGraph {
    nodes: GraphNode[];
    edges: GraphEdge[];
    graphDigest: string;
}

export interface AffectedGate {
    id: string;
    mode: 'REQUALIFY_AFFECTED' | 'REQUALIFY_CONSERVATIVE';
    path: string[];
    uncertain: boolean;
}

export interface ImpactAnalysisResult {
    status: 'ANALYZED' | 'UNKNOWN_NODE';
    advisoryOnly: true;
    changedNodeId: string;
    graphDigest: string;
    conservativeFallback: boolean;
    affectedGates: AffectedGate[];
    affectedRequirements: string[];
    cycleDetected: boolean;
}

const VALID_NODE_KINDS = new Set<string>([
    'requirement',
    'verification_gate',
    'source_file',
    'documentation',
    'config',
    'uncertain_boundary',
]);

const VALID_EDGE_TYPES = new Set<string>([
    'verified_by',
    'covers',
    'imports',
    'dynamic_import',
    'configured_by',
    'depends_on',
]);

function sha256Text(s: string): string {
    return createHash('sha256').update(s, 'utf8').digest('hex');
}

function cmp(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Validates and canonicalizes an in-memory Engineering Dependency Graph.
 * Rejects empty/invalid/duplicate identities and dangling edge endpoints.
 */
export function buildDependencyGraph(input: { nodes: GraphNode[]; edges: GraphEdge[] }): CanonicalDependencyGraph {
    if (!input || typeof input !== 'object' || !Array.isArray(input.nodes) || !Array.isArray(input.edges)) {
        throw new Error('Invalid graph input: nodes and edges must be arrays');
    }

    const nodeMap = new Map<string, GraphNode>();
    for (const n of input.nodes) {
        if (!n || typeof n.id !== 'string' || n.id.trim().length === 0) {
            throw new Error('Invalid graph node: id must be a non-empty string');
        }
        if (!VALID_NODE_KINDS.has(n.kind)) {
            throw new Error(`Invalid graph node kind '${n.kind}' for node '${n.id}'`);
        }
        if (nodeMap.has(n.id)) {
            throw new Error(`Duplicate graph node id '${n.id}'`);
        }
        nodeMap.set(n.id, { id: n.id, kind: n.kind });
    }

    const edgeKeys = new Set<string>();
    const edges: GraphEdge[] = [];
    for (const e of input.edges) {
        if (!e || typeof e.from !== 'string' || typeof e.to !== 'string') {
            throw new Error('Invalid graph edge: from and to must be strings');
        }
        if (!nodeMap.has(e.from)) {
            throw new Error(`Incomplete graph edge: unknown source node '${e.from}'`);
        }
        if (!nodeMap.has(e.to)) {
            throw new Error(`Incomplete graph edge: unknown target node '${e.to}'`);
        }
        if (!VALID_EDGE_TYPES.has(e.type)) {
            throw new Error(`Invalid graph edge type '${e.type}'`);
        }
        if (e.certainty !== 'CERTAIN' && e.certainty !== 'UNCERTAIN') {
            throw new Error(`Invalid graph edge certainty '${e.certainty}'`);
        }
        const key = `${e.from}\0${e.to}\0${e.type}\0${e.certainty}`;
        if (edgeKeys.has(key)) {
            throw new Error(`Duplicate graph edge '${e.from} -> ${e.to} (${e.type}, ${e.certainty})'`);
        }
        edgeKeys.add(key);
        edges.push({ from: e.from, to: e.to, type: e.type, certainty: e.certainty });
    }

    const canonicalNodes = Array.from(nodeMap.values()).sort((a, b) => cmp(a.id, b.id));
    const canonicalEdges = edges.sort((a, b) =>
        cmp(a.from, b.from) ||
        cmp(a.to, b.to) ||
        cmp(a.type, b.type) ||
        cmp(a.certainty, b.certainty)
    );

    const graphDigest = sha256Text(JSON.stringify({ nodes: canonicalNodes, edges: canonicalEdges }));
    return { nodes: canonicalNodes, edges: canonicalEdges, graphDigest };
}

/**
 * Genuine directed cycle detection using 3-color DFS (WHITE=0, GRAY=1, BLACK=2).
 * Converging acyclic paths (diamond DAGs) revisit BLACK nodes and are NOT classified as cycles.
 */
function hasGenuineCycleFrom(startId: string, adj: Map<string, GraphEdge[]>): boolean {
    const color = new Map<string, 0 | 1 | 2>();
    const dfs = (u: string): boolean => {
        color.set(u, 1); // GRAY
        for (const e of adj.get(u) || []) {
            const v = e.from;
            const c = color.get(v) || 0;
            if (c === 1) return true; // back-edge => genuine directed cycle
            if (c === 0 && dfs(v)) return true;
        }
        color.set(u, 2); // BLACK
        return false;
    };
    return dfs(startId);
}

/**
 * Deterministic, order-independent reverse-impact analysis.
 * Advisory only: never authorizes evidence preservation or verified completion.
 */
export function analyzeDependencyImpact(graph: CanonicalDependencyGraph, changedNodeId: string): ImpactAnalysisResult {
    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    const reverseAdj = new Map<string, GraphEdge[]>();
    for (const e of graph.edges) {
        if (!reverseAdj.has(e.to)) reverseAdj.set(e.to, []);
        reverseAdj.get(e.to)!.push(e);
    }
    for (const list of reverseAdj.values()) {
        list.sort((a, b) => cmp(a.from, b.from) || cmp(a.type, b.type) || cmp(a.certainty, b.certainty));
    }

    // Conservative fallback for unknown node: flag all verification gates & requirements
    if (!nodeMap.has(changedNodeId)) {
        const allGates = graph.nodes
            .filter((n) => n.kind === 'verification_gate')
            .sort((a, b) => cmp(a.id, b.id))
            .map((n): AffectedGate => ({ id: n.id, mode: 'REQUALIFY_CONSERVATIVE', path: [], uncertain: true }));
        const allReqs = graph.nodes
            .filter((n) => n.kind === 'requirement')
            .sort((a, b) => cmp(a.id, b.id))
            .map((n) => n.id);
        return {
            status: 'UNKNOWN_NODE',
            advisoryOnly: true,
            changedNodeId,
            graphDigest: graph.graphDigest,
            conservativeFallback: true,
            affectedGates: allGates,
            affectedRequirements: allReqs,
            cycleDetected: false,
        };
    }

    const cycleDetected = hasGenuineCycleFrom(changedNodeId, reverseAdj);

    // Order-independent uncertainty propagation:
    // A node reached via ANY uncertain path is marked uncertain (UNCERTAIN > CERTAIN).
    const nodeUncertain = new Map<string, boolean>([[changedNodeId, false]]);
    const shortestPath = new Map<string, string[]>([[changedNodeId, [changedNodeId]]]);
    const queue: string[] = [changedNodeId];

    while (queue.length > 0) {
        const cur = queue.shift()!;
        const curUnc = nodeUncertain.get(cur) ?? false;
        const curPath = shortestPath.get(cur)!;

        for (const e of reverseAdj.get(cur) || []) {
            const next = e.from;
            const edgeUnc = curUnc || e.certainty === 'UNCERTAIN';
            if (!nodeUncertain.has(next)) {
                nodeUncertain.set(next, edgeUnc);
                shortestPath.set(next, [...curPath, next]);
                queue.push(next);
            } else if (edgeUnc && !nodeUncertain.get(next)) {
                // Upgrade CERTAIN -> UNCERTAIN conservatively if an alternate path is uncertain
                nodeUncertain.set(next, true);
                shortestPath.set(next, [...curPath, next]);
                queue.push(next);
            }
        }
    }

    const affectedGates: AffectedGate[] = [];
    const affectedRequirements: string[] = [];

    for (const [id, unc] of Array.from(nodeUncertain.entries()).sort((a, b) => cmp(a[0], b[0]))) {
        if (id === changedNodeId) continue;
        const kind = nodeMap.get(id)?.kind;
        if (kind === 'verification_gate') {
            affectedGates.push({
                id,
                mode: unc ? 'REQUALIFY_CONSERVATIVE' : 'REQUALIFY_AFFECTED',
                path: shortestPath.get(id) || [id],
                uncertain: unc,
            });
        } else if (kind === 'requirement') {
            affectedRequirements.push(id);
        }
    }

    return {
        status: 'ANALYZED',
        advisoryOnly: true,
        changedNodeId,
        graphDigest: graph.graphDigest,
        conservativeFallback: false,
        affectedGates,
        affectedRequirements,
        cycleDetected,
    };
}
