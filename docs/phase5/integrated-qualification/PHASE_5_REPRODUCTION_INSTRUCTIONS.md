# Phase 5 — Reproduction Instructions (v1.1)

1. Checkout the corrective qualification branch:
   ```bash
   git checkout feat/phase5-integrated-qualification
   ```
2. Run the executed regression suites:
   ```bash
   node src/governance/test-stage4.1-correspondence.mjs
   node src/governance/test-stage4.2-coverage.mjs
   node src/governance/test-stage4.3-auth-state.mjs
   node src/governance/test-stage4.4-recovery.mjs
   node src/governance/test-stage4.5-authority.mjs
   node src/governance/test-stage4.6-recursive.mjs
   node scripts/research/stage5.6-md/run_s56_md_qualified.mjs
   ```
   Expected: all 7 exit with code `0`.
3. Verify zero production changes against Stage 5.6 founder acceptance:
   ```bash
   git diff --name-status 67044dfae3dc94df97f46654a20ed95c98dd9f3a..HEAD -- mcp-server/src src/governance package.json package-lock.json mcp-server/package.json mcp-server/package-lock.json tsconfig.json mcp-server/tsconfig.json
   ```
   Expected: empty output, exit code `0`.
