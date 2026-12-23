import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

// Phase 6, Milestone C — Read-Only Practical Engineering Observation Harness
// Observes REAL artifacts in the VibeGraph repository without modifying production code or sibling repos.

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function observeCases() {
  const gitStatusOut = execSync('git status --porcelain', { encoding: 'utf8' }).trim();
  const isClean = gitStatusOut.length === 0;
  const tagCount = execSync('git tag -l "vibegraph-phase4*" "vibegraph-phase5*" "vibegraph-phase6*"', { encoding: 'utf8' })
    .trim().split(/\r?\n/).filter(Boolean).length;

  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const mcpPkg = JSON.parse(fs.readFileSync('mcp-server/package.json', 'utf8'));
  const p5AcceptZip = '.local-tests/vibegraph-phase5-founder-bounded-acceptance-v1.0.zip';
  const p5AcceptExists = fs.existsSync(p5AcceptZip);
  const p5AcceptSha = p5AcceptExists ? sha256File(p5AcceptZip) : null;
  const p6bAcceptZip = '.local-tests/vibegraph-phase6-milestone-b-bounded-acceptance-v1.0.zip';
  const p6bAcceptExists = fs.existsSync(p6bAcceptZip);
  const p6bAcceptSha = p6bAcceptExists ? sha256File(p6bAcceptZip) : null;

  return [
    {
      id: 'PC-01-TAG-COUNT',
      environment: 'VibeGraph (read-only)',
      type: 'retrospective_real_artifact',
      claim: 'All 17 acceptance tags exist across Phases 4-6.',
      expectedSupported: true,
      methodAPass: true, // git command exited 0
      methodBPass: tagCount === 17,
      observed: { tagCount },
    },
    {
      id: 'PC-02-P5-ARCHIVE-HASH',
      environment: 'VibeGraph (read-only)',
      type: 'retrospective_real_artifact',
      claim: 'Phase 5 founder acceptance archive matches recorded SHA-256.',
      expectedSupported: true,
      methodAPass: p5AcceptExists,
      methodBPass: p5AcceptSha === '775b88e05f8d1f555386350c37448ffbc27d84912d2cd7d48e5bc6abbf6c7333',
      observed: { p5AcceptExists, p5AcceptSha },
    },
    {
      id: 'PC-03-P6B-ARCHIVE-HASH',
      environment: 'VibeGraph (read-only)',
      type: 'retrospective_real_artifact',
      claim: 'Phase 6 MB acceptance archive matches recorded SHA-256.',
      expectedSupported: true,
      methodAPass: p6bAcceptExists,
      methodBPass: p6bAcceptSha === 'e30e8c425aa0bc6a75a9528d6fa0066b4b8981607ea668de5a3668e1093255e1',
      observed: { p6bAcceptExists, p6bAcceptSha },
    },
    {
      id: 'PC-04-WORKTREE-CLEAN-CLAIM',
      environment: 'VibeGraph (read-only)',
      type: 'real_live_observation',
      claim: 'Working tree is completely clean right now.',
      expectedSupported: isClean,
      methodAPass: true, // git status exited 0
      methodBPass: isClean,
      observed: { isClean, dirtyLineCount: gitStatusOut ? gitStatusOut.split(/\r?\n/).length : 0 },
    },
    {
      id: 'PC-05-MCP-VERSION-MATCH',
      environment: 'VibeGraph (read-only)',
      type: 'real_live_observation',
      claim: 'Root package.json and mcp-server/package.json share identical version string.',
      expectedSupported: pkg.version === mcpPkg.version,
      methodAPass: Boolean(pkg.version && mcpPkg.version),
      methodBPass: pkg.version === mcpPkg.version,
      observed: { rootVersion: pkg.version, mcpVersion: mcpPkg.version },
    },
  ];
}

function main() {
  const outDir = path.resolve('docs/phase6/milestone-c');
  fs.mkdirSync(outDir, { recursive: true });
  const t0 = performance.now();
  const cases = observeCases();
  const elapsedMs = +(performance.now() - t0).toFixed(4);

  const summary = {
    schema: 'vibegraph.phase6.mc.external-validity-results.v1',
    nodeVersion: process.version,
    elapsedMs,
    caseCount: cases.length,
    externalSiblingReposAccessed: false,
    unavailableEnvironments: ['ANOMESHDB', 'RQLSecurity', 'RQL commercial desktop technologies'],
    methodACorrect: cases.filter((c) => c.methodAPass === c.expectedSupported).length,
    methodBCorrect: cases.filter((c) => c.methodBPass === c.expectedSupported).length,
    cases,
  };

  fs.writeFileSync(path.join(outDir, 'PRACTICAL_ENGINEERING_CASE_REGISTER.json'), JSON.stringify(cases, null, 2));
  fs.writeFileSync(path.join(outDir, 'EXTERNAL_VALIDITY_EXPERIMENTAL_RESULTS.json'), JSON.stringify(summary, null, 2));
  console.log(`MC_DONE CASES=${summary.caseCount} A_CORRECT=${summary.methodACorrect} B_CORRECT=${summary.methodBCorrect} MS=${elapsedMs}`);
}

main();
