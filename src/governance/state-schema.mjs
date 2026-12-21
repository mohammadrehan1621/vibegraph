export const UNIFIED_SCHEMA_VERSION = '3.1.0';

export function createInitialUnifiedState({
  projectId,
  workspaceRoot,
  conversationId,
  sessionId,
  pipelineId = 'offline-local'
}) {
  if (!projectId || !workspaceRoot || !conversationId || !sessionId) {
    throw new Error('MISSING_REQUIRED_PROJECT_FIELDS');
  }
  return {
    schemaVersion: UNIFIED_SCHEMA_VERSION,
    projectId,
    workspaceRoot,
    conversationId,
    sessionId,
    pipelineId,
    revision: 1,
    contractId: null,
    lifecyclePhase: 'REGISTERED',
    requirements: [],
    contradictions: [],
    authorizations: [],
    acceptanceDefinitions: [],
    acceptanceEvidence: [],
    completionDecision: { completed: false, reason: 'NOT_EVALUATED' },
    historicalLineage: [],
    persistenceMetadata: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  };
}
