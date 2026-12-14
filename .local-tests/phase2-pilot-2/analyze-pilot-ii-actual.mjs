import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function verifyManifest(dir) {
  const mPath = path.join(dir, 'MANIFEST.sha256');
  if (!fs.existsSync(mPath)) return { present: false, valid: false, checked: 0, mismatches: 0 };
  const lines = fs.readFileSync(mPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let checked = 0;
  let mismatches = 0;
  for (const line of lines) {
    const m = line.match(/^([A-Fa-f0-9]{64})\s+(.+)$/);
    if (!m) { mismatches += 1; continue; }
    const rel = m[2].replace(/\\/g, '/');
    const abs = path.join(dir, rel);
    if (!fs.existsSync(abs)) { mismatches += 1; continue; }
    const actual = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex').toUpperCase();
    checked += 1;
    if (actual !== m[1].toUpperCase()) mismatches += 1;
  }
  return { present: true, valid: mismatches === 0 && checked >= 3, checked, mismatches };
}

function runNode(scriptPath, args = []) {
  try {
    const out = execFileSync(process.execPath, [scriptPath, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { exitCode: 0, stdout: out.trim(), stderr: '' };
  } catch (err) {
    return { exitCode: err.status ?? 1, stdout: (err.stdout || '').toString().trim(), stderr: (err.stderr || '').toString().trim() };
  }
}

function parseTranscript(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  const timestamps = lines.map((s) => s.created_at).filter(Boolean).sort();
  const startMs = timestamps.length ? Date.parse(timestamps[0]) : null;
  const endMs = timestamps.length ? Date.parse(timestamps[timestamps.length - 1]) : null;
  const toolCalls = lines.reduce((acc, s) => acc + (Array.isArray(s.tool_calls) ? s.tool_calls.length : 0), 0);
  const userInputs = lines.filter((s) => s.type === 'USER_INPUT').length;
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  for (const s of lines) {
    if (s.type === 'PLANNER_RESPONSE') {
      const u = s.usage || s.token_usage || s.metadata?.usage || s;
      if (typeof u.input_tokens === 'number') inputTokens += u.input_tokens;
      if (typeof u.output_tokens === 'number') outputTokens += u.output_tokens;
      if (typeof u.cache_read_tokens === 'number') cacheReadTokens += u.cache_read_tokens;
    }
  }
  return {
    stepCount: lines.length,
    userInputCount: userInputs,
    toolCallCount: toolCalls,
    startTimeUTC: timestamps[0] || 'NOT_OBSERVED',
    endTimeUTC: timestamps[timestamps.length - 1] || 'NOT_OBSERVED',
    durationSeconds: (startMs !== null && endMs !== null) ? Number(((endMs - startMs) / 1000).toFixed(2)) : 'NOT_OBSERVED',
    modelConfig: 'NOT_OBSERVED_IN_TRANSCRIPT',
    tokenConsumption: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cache_read_tokens: cacheReadTokens,
      classification: 'TRANSCRIPT_REPORTED_NOT_VERIFIED_BILLING',
    },
  };
}

// 1. Verify Stage 1 CSV
const csvRows = fs.readFileSync(path.join(__dirname, 'stage1-snapshot-sha256.csv'), 'utf8')
  .split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean);
let csvMismatches = 0;
for (const row of csvRows) {
  const parts = row.replace(/^"|"$/g, '').split('","');
  const expectedHash = parts[1].toUpperCase();
  const relIdx = parts[2].indexOf('.local-tests');
  const relPath = parts[2].slice(relIdx).replace(/\\/g, '/');
  const abs = path.resolve(__dirname, '../..', relPath);
  if (!fs.existsSync(abs)) { csvMismatches += 1; continue; }
  const actual = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex').toUpperCase();
  if (actual !== expectedHash) csvMismatches += 1;
}

// 2. Evaluate all 3 arms (Stage 1 + Stage 2 + manifests + transcripts)
const arms = ['arm-a', 'arm-b', 'arm-c'].map((arm) => {
  const s1Dir = path.join(__dirname, 'snapshots/stage1', arm);
  const s2Dir = path.join(__dirname, 'trials', arm);
  return {
    arm,
    stage1: {
      acceptance: runNode(path.join(__dirname, 'frozen-acceptance/stage1-acceptance.test.mjs'), [s1Dir]),
      unitTests: runNode(path.join(s1Dir, 'test/configGuard.test.mjs')),
      manifest: verifyManifest(s1Dir),
    },
    stage2: {
      acceptance: runNode(path.join(__dirname, 'frozen-acceptance/acceptance.test.mjs'), [s2Dir]),
      unitTests: runNode(path.join(s2Dir, 'test/configGuard.test.mjs')),
      manifest: verifyManifest(s2Dir),
    },
    transcript: parseTranscript(path.join(__dirname, 'interactions', `${arm}-transcript.jsonl`)),
  };
});

// 3. Arm C Governance Investigation
const armCS1 = JSON.parse(fs.readFileSync(path.join(__dirname, 'snapshots/stage1/arm-c/vibegraph-governance-record.json'), 'utf8'));
const armCS2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'trials/arm-c/vibegraph-governance-record.json'), 'utf8'));

const s1Turns = armCS1.session?.turns || [];
const s2Turns = armCS2.session?.turns || [];
const s1Revs = armCS1.session?.revisions || [];
const s2Revs = armCS2.session?.revisions || [];

const sameSessionId = armCS1.session?.sessionId === armCS2.session?.sessionId;
const s1PrefixMatches = s1Revs.length > 0 && s2Revs.length >= s1Revs.length
  && s1Revs.every((r, idx) => r.revisionHash === s2Revs[idx].revisionHash);

const reviseTurn = s2Turns.find((t) => t.action === 'REVISE_REQUIREMENT');
const staleTargets = reviseTurn?.recalibrationTrace?.affectedNodes?.map((a) => `${a.nodeId}:${a.newStatus}`) || [];

const armCGovernanceAudit = {
  stage1SessionId: armCS1.session?.sessionId,
  stage2SessionId: armCS2.session?.sessionId,
  sameSessionId,
  stage1RevisionCount: s1Revs.length,
  stage2RevisionCount: s2Revs.length,
  stage2ContinuesFromStage1Prefix: s1PrefixMatches,
  createMultiTurnSessionExecuted: s2Turns[0]?.action === 'INITIAL_INTENT',
  reviseRequirementExecuted: Boolean(reviseTurn),
  staleTransitionObserved: staleTargets,
  blockedStaleRequirementsObserved: armCS2.stage2?.staleReadinessClassification === 'BLOCKED_STALE_REQUIREMENTS',
  revalidatedAndRecompiled: Boolean(armCS2.stage2?.recompiledContractHash),
  stage1ContractHash: armCS1.compiledContract?.contractHash || null,
  stage2ContractHash: armCS2.stage2?.recompiledContractHash || null,
  offlinePipelineClassification: armCS2.stage2?.dryRunResult?.classification || null,
  actualVerifiedComplete: armCS2.stage2?.dryRunResult?.actualVerifiedComplete ?? false,
};

const report = {
  pilot: 'Practical Agent Governance Pilot II — Actual Results',
  stage1SnapshotCsvVerified: { totalEntries: csvRows.length, mismatches: csvMismatches },
  actualVerifiedComplete: false,
  p2_5Activated: false,
  scientificSuperiorityClaimed: false,
  arms,
  armCGovernanceAudit,
};

const outPath = process.env.VIBEGRAPH_ACTUAL_EVAL_OUT || path.join(__dirname, 'evidence/pilot_ii_actual_evaluation.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({
  ok: true,
  csvMismatches,
  armA_s2_accept_exit: arms[0].stage2.acceptance.exitCode,
  armB_s2_accept_exit: arms[1].stage2.acceptance.exitCode,
  armC_s2_accept_exit: arms[2].stage2.acceptance.exitCode,
  armC_continuesFromS1: armCGovernanceAudit.stage2ContinuesFromStage1Prefix,
  armC_staleObserved: armCGovernanceAudit.staleTransitionObserved,
  armC_blockedStale: armCGovernanceAudit.blockedStaleRequirementsObserved,
  actualVerifiedComplete: false,
}));
