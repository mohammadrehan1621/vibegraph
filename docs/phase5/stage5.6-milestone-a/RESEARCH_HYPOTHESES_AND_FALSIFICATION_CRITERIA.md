# Research Hypotheses and Falsification Criteria

| ID | Hypothesis (H1) | Null Hypothesis (H0) | Adverse-Outcome / Falsification Condition |
| :--- | :--- | :--- | :--- |
| **H1-VERIFY** | Baseline C/D executes fewer unnecessary obligations than Baseline B on localized or doc-only changes. | Executed obligation counts do not differ meaningfully from Baseline B. | C/D executes more work or fails to skip demonstrably unrelated checks. |
| **H2-COVERAGE** | Baseline C/D preserves all independently required obligations (`missed = 0`). | Baseline C/D omits required obligations at a non-zero rate. | Any `missed_obligations > 0` on a required change falsifies safe preservation. |
| **H3-CLAIMS** | Integrated governance (D) rejects unsupported completion claims / missing or stale evidence. | D accepts claims identically to unguarded workflows. | Any incorrect acceptance of failed/missing/stale evidence. |
| **H4-RECOVERY** | Stage 5.4 continuity preserves visibility of interrupted verification without blind replay. | Interruption leaves state indistinguishable from completion or triggers unintended replay. | Silent completion or unlogged replay after simulated interruption. |
| **H5-OVERHEAD** | On favorable workloads, saved execution time outweighs planning/governance overhead. | Total workflow time of D ≥ B. | Overhead exceeds verification savings on small/broad/doc-only workloads. |
| **H6-MAINT** | Governance/storage overhead remains bounded and proportional. | Artifact growth or maintenance cost scales disproportionately to project benefit. | Storage or maintenance cost dominates without compensating defect detection. |
| **H7-AI-TOKENS** | Structured contracts/plans reduce wasted AI tool calls and token usage. | No measurable reduction vs. Baseline A (or unavailable telemetry prevents test). | **Deferred** until reliable provider telemetry is available; never fabricated. |
