# VibeGraph — Key Decision Log

1. **Gall's Law / Level B Deferral**: OS-level sandboxing/Windows Sandbox remains `ADVANCED_GOVERNANCE_DEFERRED`.
2. **Untrusted Proposer Boundary**: AI/model outputs (`DiscoveryProvider`, `LocalHttpModelAdapter`, `LocalHttpFollowUpAdapter`, `importColabInferenceExport`, `importColabMultiTurnExport`) are strictly untrusted proposals; deterministic gates retain sole authority.
3. **Production Validator Boundary**: Live `register_task_contract` / production validator parity remains deferred until Phase Two production activation is authorized.
4. **Scientific Dependencies**: `M-02` (question ranking) and `M-08` (provenance calibration) remain deferred; operator will complete the RQL M-08 Google Colab experiment before resuming Pilot II trials.
5. **Private Archival Remote**: Experimental branches and checkpoints must only be pushed to `archive` (`mohammadrehan1621/vibegraph-private-archive`), never public `origin/master`.
6. **Pilot II Honesty Boundary**: `INCONCLUSIVE_PENDING_OPERATOR_TRIALS` — no agent behavior is simulated or hard-coded; `actualVerifiedComplete: false`, `independentHumanApprovalVerified: false`, `P2.5: NOT_ACTIVATED`.
