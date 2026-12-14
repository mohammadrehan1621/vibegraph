# VibeGraph Bounded Self-Governance Pilot — Known Limitations

1. **No Scientific Superiority Claim**: This is a single-project, bounded engineering pilot (`task-ledger-cli`). It demonstrates mechanism behavior (detecting missing deliverables, stale confirmations, contradictions, and unauthorized changes) and does **not** establish statistical or general scientific superiority.
2. **Simulated Pipeline Authority**: `bindOfflinePipeline` produces `DRY_RUN_COMPLETE_SIMULATED` with `actualVerifiedComplete: false`. Production `register_task_contract` / `run_gate_check` / `validate_task_completion` were not activated.
3. **Scripted Confirmation**: `confirmRequirement` used `confirmationMode: 'SCRIPTED_DEMO'` (`independentHumanApprovalVerified: false`).
4. **Deferred Research**: `M-02` (question ranking), `M-08` (provenance calibration), Level B OS isolation, and `P2.5` remain deferred/inactive.
