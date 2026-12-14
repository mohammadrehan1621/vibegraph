# VibeGraph Phase Two P2.4 — Known Limitations & Boundaries

1. **Bounded Deterministic Contradiction Engine (No Unrestricted NLI)**:
   - `p2_4-contradiction-engine.mjs` evaluates explicit structured rules (`RULE_MUTUALLY_EXCLUSIVE_REQUIREMENTS`, `RULE_CONFLICTING_CONSTRAINTS`, `RULE_DEPENDENCY_AND_WITHDRAWAL`, `RULE_STALE_CONFIRMATIONS`, `RULE_UNSUPPORTED_COMBINATIONS`, `RULE_CONTRADICTORY_REVISIONS`, plus custom registered rules).
   - It does **not** perform unrestricted natural-language contradiction detection (`unrestrictedNlSupported: false`).
   - Epistemic distinction is explicit: `PROVEN_CONTRADICTION` (confirmed incompatible pair/structural rule) vs `SUSPECTED_INCOMPATIBILITY` (unconfirmed `INFERRED`/`OPEN` proposal) vs `INSUFFICIENT_INFORMATION` (missing paired constraint value).

2. **Deferred Scientific Dependencies**:
   - **M-02** (optimal question ranking / elicitation strategy) remains deferred; follow-up ordering uses transparent deterministic topological rules (`rankingBasis: 'DETERMINISTIC_TOPO_ORDER_NOT_M02_OPTIMAL'`).
   - **M-08** (provenance-based uncertainty calibration) remains blocked (`M08_CALIBRATION_BLOCKED`).

3. **Offline Simulation & Confirmation Boundary**:
   - All P2.4 -> P2.1 -> P2.2 end-to-end runs execute offline synthetic pipelines with `actualVerifiedComplete: false` and zero external command execution.
   - `confirmRequirement` tracks `confirmationMode` (`SCRIPTED_DEMO` vs `OPERATOR_RECORDED`) and preserves `independentHumanApprovalVerified: false` in offline tests so scripted demonstrations are never mistaken for independent human sign-off.

4. **Local Live Inference & Production Boundary**:
   - Live Ollama daemon was not running locally (`OLLAMA_UNAVAILABLE` during P2.3); `LocalHttpFollowUpAdapter` was verified against an isolated loopback HTTP mock server (`127.0.0.1`) and genuine P2.3 Qwen Colab export replay (`vibegraph_colab_p23_export.json`).
   - Production `mcp-server/src/index.ts`, `enforcement.ts`, Level B OS isolation, and public `origin/master` remain untouched.
