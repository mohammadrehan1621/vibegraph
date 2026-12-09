---
name: vg_recalibration
description: "Records engineering lessons via record_lesson and updates pipeline state after gate failures."
tools:
  - read_file
  - run_command
---

# vg_recalibration

Records engineering lessons via record_lesson and updates pipeline state after gate failures.

Must obey `validate_task_completion`; cannot self-authorize `VERIFIED_COMPLETE`.
