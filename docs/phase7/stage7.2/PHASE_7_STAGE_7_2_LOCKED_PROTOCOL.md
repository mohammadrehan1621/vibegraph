# Phase 7, Stage 7.2 — Locked Practical Qualification Protocol

**Institution:** Rehan Quant Lab (RQL)  
**Branch:** `feat/phase7-stage7.2-practical-qualification`  
**Base Commit (Stage 7.1 Acceptance):** `ca2389507066ce7332b7f2771c1290d6fab19f51`  
**Zero Production Code Changes. Zero Sibling Repository Modifications.**

> This protocol is committed in its own immutable Git checkpoint **prior** to executing the practical qualification harness.

## 1. Representative Workflows (Isolated Disposable Environments)
Because sibling production repositories are protected and not directly modified, both workflows execute in isolated temporary directories using **actual existing VibeGraph modules** (`mcp-server/dist/enforcement.js`, `mcp-server/dist/dependency-graph.js`, `src/governance/independent-authority.mjs`):

1. **ANOMESHDB Representative Workflow:** State-integrity & recovery-evidence verification on a simulated key-value snapshot (`snapshot.json` + `verify-state.mjs`). Compares ordinary exit-code verification vs. VibeGraph-assisted (`evaluateScopedEvidence` + `beginVerificationOperation` / `getInFlightOperations` `Map` visibility + negative control for silent snapshot corruption).
2. **RQLSecurity Representative Workflow:** Security-invariant & artifact-integrity verification on a policy manifest (`policy.json` + `verify-policy.mjs`). Compares ordinary exit-code verification vs. VibeGraph-assisted (`evaluateScopedEvidence` + SHA-256 artifact integrity + negative control for tampered policy artifact).

## 2. Measurements & Finite Completion Criteria
- Verification correctness, negative-control rejection, execution time (`ms`), unsupported completion detection, manual intervention, and operational overhead.
- Stage 7.2 concludes once both workflows execute with preserved raw results, negative controls, residual qualifications, and comparative utility assessment.
- VibeGraph is **not** presumed to outperform the ordinary baseline.
