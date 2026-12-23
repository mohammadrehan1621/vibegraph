# Reproduction Instructions — Phase 7, Stage 7.3

1. Checkout branch `feat/phase7-stage7.3-final-qualification` (after locked protocol commit `7aa181a0fbbfd3e3080a97e12bfbb27d39d8d749`).
2. Run:
   ```bash
   node scripts/research/phase7-s73/run_p7_s73_final_qual.mjs
   ```
   Expected: exit code `0`, `P7_S73_DONE LIVE_TOOLS=59 INSTALL_OK=true E2E_OK=true FR_OK=true`.
3. Verify zero production changes vs. Stage 7.2 acceptance (`fb9eb53d6030b6e651f563ce384866435bcc8505`):
   ```bash
   git diff --name-status fb9eb53d6030b6e651f563ce384866435bcc8505..HEAD -- mcp-server/src src/governance package.json package-lock.json mcp-server/package.json mcp-server/package-lock.json tsconfig.json mcp-server/tsconfig.json
   ```
   Expected: empty output, exit code `0`.
