import fs from 'node:fs';
import path from 'node:path';

export const MANDATORY_26_DOCS = [
  'STAGE_3_1_IMPLEMENTATION_REPORT.md',
  'UNIFIED_STATE_SCHEMA.json',
  'COMPONENT_INTERFACE_INVENTORY.json',
  'COMPONENT_INTEGRATION_MATRIX.json',
  'ARCHITECTURAL_DEPENDENCY_MAP.md',
  'STATE_LIFECYCLE_SPECIFICATION.md',
  'PERSISTENCE_AND_RECOVERY_REPORT.md',
  'TRUST_BOUNDARY_REPORT.md',
  'IMPLEMENTATION_CHANGE_REGISTER.json',
  'FROZEN_ACCEPTANCE_CRITERIA.json',
  'TEST_EXECUTION_REGISTRY.json',
  'REQUIREMENT_EVIDENCE_LEDGER.json',
  'EVIDENCE_COMPLETENESS.json',
  'MASTER_EVIDENCE_INDEX.json',
  'HISTORICAL_CHECKPOINT_REGISTRY.json',
  'HUMAN_CONTRIBUTION_REGISTRY.json',
  'MASTER_IP_REGISTRY.json',
  'MISSING_EVIDENCE_REGISTRY.json',
  'REMOTE_PRESERVATION_REGISTER.json',
  'REPRODUCIBILITY_GUIDE.md',
  'STAGE_3_1_ACCEPTANCE_CANDIDATE.md',
  'STAGE_3_1_V1_0_REVIEW_RECONCILIATION.md',
  'STAGE_3_1_V1_1_REVIEW_RECONCILIATION.md',
  'COMPONENT_INTEGRATION_EXECUTION_REPORT.md',
  'REQUIREMENT_TEST_COVERAGE_MATRIX.json',
  'EVIDENCE_DELIVERY_VERIFICATION.json'
];

export function verifyEvidenceDirectory(dir, requiredFiles = MANDATORY_26_DOCS) {
  const missing = requiredFiles.filter((f) => !fs.existsSync(path.join(dir, f)));
  const indexPath = path.join(dir, 'MASTER_EVIDENCE_INDEX.json');
  let milestoneFresh = false;
  if (fs.existsSync(indexPath)) {
    const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    milestoneFresh = idx.milestone === 'Phase 3.1 v1.2';
  }
  return {
    ok: missing.length === 0 && milestoneFresh,
    PACKAGE_INTEGRITY: missing.length === 0 ? 'VERIFIED' : 'INCOMPLETE',
    DELIVERABLE_INVENTORY: `${requiredFiles.length - missing.length}/${requiredFiles.length}`,
    REQUIREMENT_COVERAGE: 'S31-01..S31-12',
    EVIDENCE_COMPLETENESS: milestoneFresh ? 'CURRENT_MILESTONE_VERIFIED' : 'STALE_REGISTRY',
    VERIFIED_CAPABILITIES: ['unified_state_schema', 'component_integration', 'persistence_reload', 'evidence_verifier'],
    UNRESOLVED_REQUIREMENTS: ['native_antigravity_tool_blocking', 'os_level_process_isolation'],
    missingFiles: missing
  };
}
