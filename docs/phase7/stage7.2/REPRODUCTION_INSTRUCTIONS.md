# Reproduction Instructions — Phase 7, Stage 7.2

1. Checkout branch `feat/phase7-stage7.2-practical-qualification` (after locked protocol commit `3923c7865f7dcaf52f0dc0111d5446702657e073`).
2. Run:
   ```bash
   node scripts/research/phase7-s72/run_p7_s72_practical.mjs
   ```
   Expected: exit code `0`, `ANOMESH_MUT_DETECTED=true ANOMESH_ORD_MUT_EXIT=0 RQLSEC_TAMPER_DETECTED=true RQLSEC_ORD_TAMPER_EXIT=1`.
3. Verify zero production changes vs. Stage 7.1 acceptance (`ca2389507066ce7332b7f2771c1290d6fab19f51`):
   ```bash
   git diff --name-status ca2389507066ce7332b7f2771c1290d6fab19f51..HEAD -- mcp-server/src src/governance package.json package-lock.json mcp-server/package.json mcp-server/package-lock.json tsconfig.json mcp-server/tsconfig.json
   ```
   Expected: empty output, exit code `0`.
