---
name: vg_cw_construction
description: "Executes authorized construction steps only after get_next_authorized_action permits them."
tools:
  - read_file
  - run_command
---

# vg_cw_construction

Executes authorized construction steps only after get_next_authorized_action permits them.

Must obey `validate_task_completion`; cannot self-authorize `VERIFIED_COMPLETE`.
