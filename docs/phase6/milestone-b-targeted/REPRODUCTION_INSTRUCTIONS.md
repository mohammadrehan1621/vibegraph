# Reproduction Instructions — Phase 6 Milestone B Targeted Qualification

1. Checkout branch `feat/phase6-milestone-b-claim-evidence-eval` (after protocol commit `1d25326284306f941ee77cf7924d13b841e62f0f`).
2. Run:
   ```bash
   node scripts/research/phase6-mb-targeted/run_p6_mb_targeted.mjs
   ```
   Expected: exit code `0`, `Baseline_C_ClaimSpecific: TP=7 FN=0 TN=3 FP=0 DET=1 FPR=0`, `DERIVED_SCOPED_OK=true CLEAN=true DIRTY_CLEAN=false`.
3. Verify zero production changes vs. original Milestone B (`ce3ec27dcdba94c50c591771a83f9a48f54fe979`):
   ```bash
   git diff --name-status ce3ec27dcdba94c50c591771a83f9a48f54fe979..HEAD -- mcp-server/src src/governance package.json package-lock.json mcp-server/package.json mcp-server/package-lock.json tsconfig.json mcp-server/tsconfig.json
   ```
   Expected: empty output, exit code `0`.
