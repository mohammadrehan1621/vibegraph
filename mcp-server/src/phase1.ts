import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { canonicalizeWorkspace, computeTaskState, getContractValidationErrors, getGitState } from './enforcement.js';

const SHARED_CORE_PATTERNS = [/^mcp-server\//i, /^package\.json$/i, /^tsconfig\.json$/i, /^plugin\//i];

function normRel(p: string): string {
  return normalize(p).replace(/\\/g, '/').replace(/^\.\//, '');
}

export function readAndValidateContractReadOnly(projectDir: string, taskId: string) {
  if (!projectDir || !existsSync(projectDir)) throw new Error(`Invalid projectDir: ${projectDir}`);
  if (typeof taskId !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(taskId) || taskId === '.' || taskId === '..') {
    throw new Error(`Invalid taskId: '${taskId}'`);
  }
  const cPath = join(projectDir, '.vibegraph', 'contracts', `${taskId}.contract.json`);
  if (!existsSync(cPath)) throw new Error(`Task contract not found: ${taskId}`);
  const contract = JSON.parse(readFileSync(cPath, 'utf8'));
  if (contract.taskId !== taskId) throw new Error(`Contract taskId mismatch: expected '${taskId}', found '${contract.taskId}'`);
  if (canonicalizeWorkspace(contract.projectDir) !== canonicalizeWorkspace(projectDir)) {
    throw new Error(`Contract workspace mismatch: '${contract.projectDir}' !== '${projectDir}'`);
  }
  const { contractHash, ...rest } = contract;
  if (createHash('sha256').update(JSON.stringify(rest)).digest('hex') !== contractHash) {
    throw new Error(`Contract hash mismatch for '${taskId}'`);
  }
  const errs = getContractValidationErrors(contract);
  if (errs.length > 0) throw new Error(`Invalid contract: ${errs.join('; ')}`);
  return contract;
}

export function analyzeRecalibrationImpact({ projectDir, taskId, changedFiles }: { projectDir: string; taskId: string; changedFiles: string[] }) {
  if (!Array.isArray(changedFiles)) throw new Error('changedFiles must be an array');
  const contract = readAndValidateContractReadOnly(projectDir, taskId);
  const gates = contract.gates || [];
  const normalizedChanges = [...new Set(changedFiles.map(normRel))].sort();
  const direct = new Set<string>();
  const unmappedChanges: string[] = [];
  const reasons: string[] = [];
  let fullRecalibrationRequired = false;

  for (const file of normalizedChanges) {
    if (SHARED_CORE_PATTERNS.some((re) => re.test(file))) {
      fullRecalibrationRequired = true;
      reasons.push(`Shared core/config file changed: ${file}`);
    }
    let matched = false;
    for (const g of gates) {
      if ((g.requiredArtifacts || []).map(normRel).includes(file)) {
        direct.add(g.gateId);
        matched = true;
      }
    }
    if (!matched) {
      unmappedChanges.push(file);
      fullRecalibrationRequired = true;
      reasons.push(`Unmapped change requires conservative full recalibration: ${file}`);
    }
  }

  const dependents = new Map<string, string[]>(gates.map((g: any) => [g.gateId, []]));
  for (const g of gates) {
    for (const dep of g.dependsOn || []) dependents.get(dep)?.push(g.gateId);
  }
  const transitive = new Set<string>();
  const queue = [...direct].sort();
  const visited = new Set(direct);
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const nextId of (dependents.get(id) || []).sort()) {
      if (!direct.has(nextId)) transitive.add(nextId);
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }
  const impacted = new Set([...direct, ...transitive]);
  const nonImpacted = gates.map((g: any) => g.gateId).filter((id: string) => !impacted.has(id)).sort();

  return {
    advisoryOnly: true,
    taskId,
    directlyImpactedGates: [...direct].sort(),
    transitivelyImpactedGates: [...transitive].sort(),
    candidateUnaffectedGates: fullRecalibrationRequired ? [] : nonImpacted,
    undeterminedImpactGates: fullRecalibrationRequired ? nonImpacted : [],
    unmappedChanges: unmappedChanges.sort(),
    fullRecalibrationRequired,
    reasons: [...new Set(reasons)].sort(),
  };
}

export function planIncrementalRecalibration({ projectDir, taskId, changedFiles }: { projectDir: string; taskId: string; changedFiles: string[] }) {
  const impact = analyzeRecalibrationImpact({ projectDir, taskId, changedFiles });
  const contract = readAndValidateContractReadOnly(projectDir, taskId);
  const state = computeTaskState(projectDir, taskId);
  const gitState = getGitState(projectDir);
  const gates = contract.gates || [];
  const gateMap = new Map<string, any>(gates.map((g: any) => [g.gateId, g]));

  const seed = new Set<string>(
    impact.fullRecalibrationRequired
      ? gates.map((g: any) => g.gateId)
      : [...impact.directlyImpactedGates, ...impact.transitivelyImpactedGates, ...gates.filter((g: any) => g.mandatory && state.gateStates[g.gateId]?.status !== 'PASS').map((g: any) => g.gateId)]
  );
  const q = [...seed];
  while (q.length > 0) {
    const id = q.shift()!;
    for (const dep of gateMap.get(id)?.dependsOn || []) {
      if (!seed.has(dep)) {
        seed.add(dep);
        q.push(dep);
      }
    }
  }
  const visited = new Set<string>();
  const reverificationPlan: string[] = [];
  const visit = (id: string) => {
    if (visited.has(id) || !seed.has(id)) return;
    visited.add(id);
    for (const dep of (gateMap.get(id)?.dependsOn || []).slice().sort()) visit(dep);
    reverificationPlan.push(id);
  };
  for (const id of [...seed].sort()) visit(id);

  return {
    advisoryOnly: true,
    authoritative: false,
    taskId,
    workspaceCanonical: canonicalizeWorkspace(projectDir),
    boundContractHash: contract.contractHash,
    boundGitState: gitState,
    boundGateStates: state.gateStates,
    boundChangedFiles: [...new Set(changedFiles.map(normRel))].sort(),
    reverificationPlan,
    fullRecalibrationRequired: impact.fullRecalibrationRequired,
  };
}

export function checkPlanFreshness(plan: any, projectDir: string, changedFiles?: string[]) {
  if (canonicalizeWorkspace(projectDir) !== plan.workspaceCanonical) return { fresh: false, reason: 'Workspace mismatch' };
  const scope = changedFiles === undefined ? 'original_declared_scope_only' : 'explicit_change_set';
  if (changedFiles !== undefined) {
    const norm = [...new Set(changedFiles.map(normRel))].sort();
    if (JSON.stringify(norm) !== JSON.stringify(plan.boundChangedFiles)) return { fresh: false, scope, reason: 'Declared change set changed' };
  }
  let contract: any;
  try {
    contract = readAndValidateContractReadOnly(projectDir, plan.taskId);
  } catch (e: any) {
    return { fresh: false, invalid: true, scope, reason: e.message };
  }
  if (contract.contractHash !== plan.boundContractHash) return { fresh: false, scope, reason: 'Contract hash changed' };
  const git = getGitState(projectDir);
  if (plan.boundGitState?.verifiable !== true || git.verifiable !== true) return { fresh: false, scope, reason: 'Source state unverifiable' };
  if (git.gitCommit !== plan.boundGitState.gitCommit || git.gitDirty !== plan.boundGitState.gitDirty || git.workingTreeDigest !== plan.boundGitState.workingTreeDigest) {
    return { fresh: false, scope, reason: 'Source/git state changed' };
  }
  const st = computeTaskState(projectDir, plan.taskId);
  if (JSON.stringify(st.gateStates) !== JSON.stringify(plan.boundGateStates)) return { fresh: false, scope, reason: 'Gate states changed' };
  return { fresh: true, scope };
}

export class ExecutableLearningRegistry {
  #lessons = new Map<string, any>();

  _verifyEvidence(evidenceRefs: any[]) {
    for (const ref of evidenceRefs) {
      if (!ref?.path || !existsSync(ref.path)) throw new Error(`Invalid evidence path: ${ref?.path}`);
      if (typeof ref.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(ref.sha256)) {
        throw new Error(`Missing or invalid sha256 for evidence: ${ref.path}`);
      }
      if (createHash('sha256').update(readFileSync(ref.path)).digest('hex').toUpperCase() !== ref.sha256.toUpperCase()) {
        throw new Error(`Evidence hash mismatch: ${ref.path}`);
      }
    }
  }

  createCandidate({ lessonId, version = '1.0.0', title, evidenceRefs, applicability, proposedCheck }: any) {
    if (!lessonId || !title) throw new Error('lessonId and title are required');
    if (this.#lessons.has(lessonId)) throw new Error(`Duplicate lessonId: ${lessonId}`);
    if (!Array.isArray(evidenceRefs) || evidenceRefs.length === 0) throw new Error('Missing evidenceRefs');
    for (const ref of evidenceRefs) {
      if (typeof ref?.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(ref.sha256)) {
        throw new Error(`Missing or invalid sha256 for evidence: ${ref?.path}`);
      }
    }
    if (!proposedCheck?.gateId?.trim() || !proposedCheck?.command?.trim()) throw new Error('Invalid proposedCheck');
    for (const p of applicability?.filePatterns || []) {
      if (typeof p !== 'string' || !p.trim()) throw new Error('Empty applicability pattern');
      new RegExp(p, 'i');
    }
    const rec = structuredClone({ lessonId, version, title, state: 'CANDIDATE', evidenceRefs, applicability: applicability || { filePatterns: [] }, proposedCheck, supersededBy: null, revokedReason: null });
    this.#lessons.set(lessonId, rec);
    return structuredClone(rec);
  }

  validateCandidate(lessonId: string) {
    const rec = this.#lessons.get(lessonId);
    if (!rec) throw new Error(`Lesson not found: ${lessonId}`);
    if (rec.state !== 'CANDIDATE') throw new Error(`Invalid transition from ${rec.state}`);
    this._verifyEvidence(rec.evidenceRefs);
    rec.state = 'VALIDATED';
    return structuredClone(rec);
  }

  approveLesson(lessonId: string, operator: string) {
    const rec = this.#lessons.get(lessonId);
    if (!rec) throw new Error(`Lesson not found: ${lessonId}`);
    if (rec.state !== 'VALIDATED') throw new Error(`Must be VALIDATED`);
    if (!operator?.trim()) throw new Error('Operator required');
    this._verifyEvidence(rec.evidenceRefs);
    rec.state = 'APPROVED';
    rec.approvedBy = operator;
    return structuredClone(rec);
  }

  revokeLesson(lessonId: string, reason: string) {
    const rec = this.#lessons.get(lessonId);
    if (!rec) throw new Error(`Lesson not found: ${lessonId}`);
    if (rec.state === 'REVOKED') throw new Error(`Lesson already REVOKED: ${lessonId}`);
    rec.state = 'REVOKED';
    rec.revokedReason = reason || 'Revoked';
    return structuredClone(rec);
  }

  supersedeLesson(lessonId: string, newLessonId: string) {
    if (lessonId === newLessonId) throw new Error('Lesson cannot supersede itself');
    const rec = this.#lessons.get(lessonId);
    if (!rec) throw new Error(`Lesson not found: ${lessonId}`);
    if (rec.state !== 'APPROVED') throw new Error(`Only APPROVED lessons can be superseded (current: ${rec.state})`);
    const rep = this.#lessons.get(newLessonId);
    if (!rep || rep.state !== 'APPROVED') throw new Error(`Replacement lesson '${newLessonId}' must exist and be APPROVED`);
    rec.state = 'SUPERSEDED';
    rec.supersededBy = newLessonId;
    return structuredClone(rec);
  }

  recommendControlsWithDiagnostics(changedFiles: string[]) {
    const recs: any[] = [];
    const invalidLessons: { lessonId: string; reason: string }[] = [];
    for (const rec of this.#lessons.values()) {
      if (rec.state !== 'APPROVED') continue;
      try {
        this._verifyEvidence(rec.evidenceRefs);
      } catch (e: any) {
        invalidLessons.push({ lessonId: rec.lessonId, reason: e.message });
        continue;
      }
      const patterns = (rec.applicability?.filePatterns || []).map((p: string) => new RegExp(p, 'i'));
      if (changedFiles.some((f) => patterns.some((re: RegExp) => re.test(f)))) {
        recs.push(structuredClone({ advisoryOnly: true, lessonId: rec.lessonId, version: rec.version, title: rec.title, proposedCheck: rec.proposedCheck }));
      }
    }
    return { recommendations: recs.sort((a, b) => a.lessonId.localeCompare(b.lessonId)), invalidLessons };
  }

  recommendControls(changedFiles: string[]) {
    return this.recommendControlsWithDiagnostics(changedFiles).recommendations;
  }
}

export function assessEcosystemHealth({ projectDir, taskId, changedFiles, plan, lessonRegistry }: { projectDir: string; taskId: string; changedFiles?: string[]; plan?: any; lessonRegistry?: ExecutableLearningRegistry }) {
  const components: Record<string, string> = {};
  const reasons: string[] = [];
  if (!projectDir || !existsSync(projectDir)) return { advisoryOnly: true, authoritative: false, overallStatus: 'BLOCKED', components: { workspace: 'BLOCKED' }, reasons: ['Invalid projectDir'] };
  const git = getGitState(projectDir);
  components.sourceState = git.verifiable ? 'HEALTHY_WITHIN_TESTED_SCOPE' : 'UNVERIFIABLE';
  try {
    readAndValidateContractReadOnly(projectDir, taskId);
    const st = computeTaskState(projectDir, taskId);
    const statuses = Object.values(st.gateStates || {}).map((g: any) => g.status);
    components.authoritativeGates = statuses.includes('FAIL') ? 'BLOCKED' : statuses.includes('STALE') ? 'STALE' : statuses.includes('NOT_TESTED') ? 'DEGRADED' : 'HEALTHY_WITHIN_TESTED_SCOPE';
  } catch (e: any) {
    components.authoritativeGates = 'BLOCKED';
    reasons.push(e.message);
    return { advisoryOnly: true, authoritative: false, overallStatus: 'BLOCKED', components, reasons };
  }
  if (plan) {
    if (plan.taskId !== taskId || plan.workspaceCanonical !== canonicalizeWorkspace(projectDir)) {
      components.recalibrationPlan = 'BLOCKED';
      reasons.push('Plan taskId or workspace mismatch');
    } else {
      const f = checkPlanFreshness(plan, projectDir, changedFiles);
      components.recalibrationPlan = f.fresh ? 'HEALTHY_WITHIN_TESTED_SCOPE' : 'STALE';
      if (!f.fresh && f.reason) reasons.push(f.reason);
    }
  } else {
    components.recalibrationPlan = 'NOT_TESTED';
  }
  let applicableLessons: any[] = [];
  if (lessonRegistry) {
    try {
      const diag = lessonRegistry.recommendControlsWithDiagnostics(changedFiles || []);
      applicableLessons = diag.recommendations;
      if (diag.invalidLessons.length > 0) {
        components.executableLearning = 'DEGRADED';
        for (const il of diag.invalidLessons) reasons.push(`Invalid lesson evidence (${il.lessonId}): ${il.reason}`);
      } else {
        components.executableLearning = 'HEALTHY_WITHIN_TESTED_SCOPE';
      }
    } catch (e: any) {
      components.executableLearning = 'BLOCKED';
      reasons.push(`Learning registry error: ${e.message}`);
    }
  } else {
    components.executableLearning = 'NOT_TESTED';
  }
  const vals = Object.values(components);
  const overallStatus = vals.includes('BLOCKED') ? 'BLOCKED' : vals.includes('UNVERIFIABLE') ? 'UNVERIFIABLE' : vals.includes('STALE') ? 'STALE' : vals.includes('DEGRADED') ? 'DEGRADED' : 'HEALTHY_WITHIN_TESTED_SCOPE';
  return {
    advisoryOnly: true,
    authoritative: false,
    taskId,
    overallStatus,
    assessedScope: Object.keys(components).filter((k) => components[k] !== 'NOT_TESTED'),
    excludedComponents: Object.keys(components).filter((k) => components[k] === 'NOT_TESTED'),
    components,
    applicableLessons,
    reasons,
  };
}
