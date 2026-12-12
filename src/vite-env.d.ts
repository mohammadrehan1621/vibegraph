declare module '@intent-engine' {
  export const NODE_STATUSES: readonly string[];

  export interface IntentNode {
    nodeId: string;
    category?: string;
    type?: string;
    label?: string;
    description?: string;
    source?: string;
    status: string;
    dependsOn?: string[];
    blocking?: boolean;
    value: string | null;
    options?: string[];
    customAnswer?: string;
    untrustedData?: boolean;
    unsupportedDomain?: boolean;
  }

  export interface IntentGraph {
    compilerVersion?: string;
    provider?: string;
    rawIntent: string;
    domain?: string;
    nodes: IntentNode[];
    history: Array<{ action: string; [key: string]: unknown }>;
  }

  export interface NecessityAssessment {
    engineeringReady: boolean;
    classification:
      | 'ENGINEERING_READY'
      | 'BLOCKED_EMPTY_GRAPH'
      | 'BLOCKED_MISSING_DEPENDENCY'
      | 'BLOCKED_DEPENDENCY_CYCLE'
      | 'BLOCKED_CONTRADICTION'
      | 'BLOCKED_UNRESOLVED_REQUIREMENTS';
    blockingOpen: string[];
    stoppingReason: string;
  }

  export interface CompiledEngineeringPrompt {
    compilerVersion?: string;
    classification: NecessityAssessment['classification'];
    markdown: string;
    json: {
      rawIntent: string;
      confirmed: IntentNode[];
      unresolved: IntentNode[];
      necessity: NecessityAssessment;
    };
  }

  export function decomposeIntent(
    rawIntent: string,
    options?: { provider?: string; domainPackage?: { domainId: string; retrievedAt?: string } | null }
  ): IntentGraph;

  export function detectCycle(nodes: IntentNode[]): boolean;

  export function answerNode(graph: IntentGraph, nodeId: string, value: string): IntentGraph;

  export function rejectNode(graph: IntentGraph, nodeId: string): IntentGraph;

  export function recalibrateOnChange(
    graph: IntentGraph,
    nodeId: string,
    newValue: string
  ): { graph: IntentGraph; staleNodes: string[] };

  export function assessNecessity(
    graph: IntentGraph | null | undefined,
    options?: { maxQuestions?: number }
  ): NecessityAssessment;

  export function compileEngineeringPrompt(graph: IntentGraph): CompiledEngineeringPrompt;

  export function importProjectJson(jsonStr: string | unknown): IntentGraph;
}
