---
trigger: always_on
description: Enforce VibeGraph task contracts, CW/ACW gates, and evidence-bound completion.
---
# VibeGraph Governance Rule

1. Register a task contract via `register_task_contract` before starting implementation.
2. Execute mandatory verification gates via `run_gate_check` (never self-authorize `PASS`).
3. Validate completion via `validate_task_completion` before declaring `VERIFIED_COMPLETE`.
