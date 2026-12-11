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
  if (changedFiles !== undefined) {
    const norm = [...new Set(changedFiles.map(normRel))].sort();
    if (JSON.stringify(norm) !== JSON.stringify(plan.boundChangedFiles)) return { fresh: false, reason: 'Declared change set changed' };
  }
  const contract = readAndValidateContractReadOnly(projectDir, plan.taskId);
  if (contract.contractHash !== plan.boundContractHash) return { fresh: false, reason: 'Contract hash changed' };
  const git = getGitState(projectDir);
  if (plan.boundGitState?.verifiable !== true || git.verifiable !== true) return { fresh: false, reason: 'Source state unverifiable' };
  if (git.gitCommit !== plan.boundGitState.gitCommit || git.gitDirty !== plan.boundGitState.gitDirty || git.workingTreeDigest !== plan.boundGitState.workingTreeDigest) {
    return { fresh: false, reason: 'Source/git state changed' };
  }
  const st = computeTaskState(projectDir, plan.taskId);
  if (JSON.stringify(st.gateStates) !== JSON.stringify(plan.boundGateStates)) return { fresh: false, reason: 'Gate states changed' };
  return { fresh: true };
}

export function assessEcosystemHealth({ projectDir, taskId, changedFiles, plan }: { projectDir: string; taskId: string; changedFiles?: string[]; plan?: any }) {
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
  const vals = Object.values(components);
  const overallStatus = vals.includes('BLOCKED') ? 'BLOCKED' : vals.includes('UNVERIFIABLE') ? 'UNVERIFIABLE' : vals.includes('STALE') ? 'STALE' : vals.includes('DEGRADED') ? 'DEGRADED' : 'HEALTHY_WITHIN_TESTED_SCOPE';
  return { advisoryOnly: true, authoritative: false, taskId, overallStatus, components, reasons };
}
