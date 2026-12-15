import fs from 'node:fs';
import path from 'node:path';

export const MANDATORY_DOCS_V13 = [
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
  'STAGE_3_1_V1_2_REVIEW_RECONCILIATION.md',
  'COMPONENT_INTEGRATION_EXECUTION_REPORT.md',
  'REQUIREMENT_TEST_COVERAGE_MATRIX.json',
  'EVIDENCE_DELIVERY_VERIFICATION.json'
];

export function verifyEvidenceDirectoryV13(dir, requiredFiles = MANDATORY_DOCS_V13) {
  const missingFiles = requiredFiles.filter((f) => !fs.existsSync(path.join(dir, f)));
  const readJson = (name) => {
    const p = path.join(dir, name);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  };
  const idx = readJson('MASTER_EVIDENCE_INDEX.json');
  const comp = readJson('EVIDENCE_COMPLETENESS.json');
  const ledger = readJson('REQUIREMENT_EVIDENCE_LEDGER.json');
  const tests = readJson('TEST_EXECUTION_REGISTRY.json');

  const indexFresh = idx?.milestone === 'Phase 3.1 v1.3';
  const compFresh = comp?.milestone === 'Phase 3.1 v1.3';
  const ledgerHasS31 = Array.isArray(ledger) && ledger.some((r) => r.reqId === 'S31-01') && ledger.some((r) => r.reqId === 'S31-12');
  const testsHaveCommands = Array.isArray(tests) && tests.length > 0 && tests.every((t) => typeof t.command === 'string' && typeof t.exitCode === 'number');

  const ok = missingFiles.length === 0 && indexFresh && compFresh && ledgerHasS31 && testsHaveCommands;
  return {
    ok,
    deliverableInventory: `${requiredFiles.length - missingFiles.length}/${requiredFiles.length}`,
    missingFiles,
    indexFresh,
    compFresh,
    ledgerHasS31,
    testsHaveCommands
  };
}
