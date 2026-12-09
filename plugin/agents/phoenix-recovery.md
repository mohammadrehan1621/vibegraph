---
name: vg_phoenix_recovery
description: "Recovers interrupted tasks from .vibegraph/contracts/ and reconciles missed filesystem events."
tools:
  - read_file
  - run_command
---

# vg_phoenix_recovery

Recovers interrupted tasks from .vibegraph/contracts/ and reconciles missed filesystem events.

Must obey `validate_task_completion`; cannot self-authorize `VERIFIED_COMPLETE`.
