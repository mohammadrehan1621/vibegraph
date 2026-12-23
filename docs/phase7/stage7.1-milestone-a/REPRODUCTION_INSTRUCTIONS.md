# Reproduction Instructions — Phase 7, Stage 7.1 Milestone A

1. Checkout branch `feat/phase7-stage7.1-milestone-a` (after locked protocol commit `d3abd271aeadfd2dbbc4522f728e53ac1aee0aff`).
2. Run:
   ```bash
   node scripts/research/phase7-s71-ma/run_p7_s71_ma_baseline.mjs
   ```
   Expected: exit code `0`, `DIST=10 GOV_MODS=19 GOV_TESTS=30 BASELINES_OK=true`.
3. Verify zero production changes vs. Phase 6 acceptance (`9fa794d4b215aa5626bd02271ee7d88bab62ec68`):
   ```bash
   git diff --name-status 9fa794d4b215aa5626bd02271ee7d88bab62ec68..HEAD -- mcp-server/src src/governance package.json package-lock.json mcp-server/package.json mcp-server/package-lock.json tsconfig.json mcp-server/tsconfig.json
   ```
   Expected: empty output, exit code `0`.
