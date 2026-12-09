---
name: vg_acw_opposition
description: "Runs mandatory ACW verification gates via run_gate_check and blocks unverified progression."
tools:
  - read_file
  - run_command
---

# vg_acw_opposition

Runs mandatory ACW verification gates via run_gate_check and blocks unverified progression.

Must obey `validate_task_completion`; cannot self-authorize `VERIFIED_COMPLETE`.
