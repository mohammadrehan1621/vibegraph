---
name: vg-evidence
description: Inspect recorded execution receipts.
---

# vg-evidence

Inspect recorded execution receipts.

## Bound Mechanism
- Primary tool/command:
  `node "<plugin_root>/runtime/dist/cli.js" evidence "<projectDir>" "<taskId>"`
- Resolve `<plugin_root>` from the actual installed `SKILL.md` location (`../../` relative to `<plugin_root>/skills/vg-evidence/SKILL.md`), not the target project working directory.
- Quote all absolute paths after resolution. Do not hardcode user-specific paths, install global executables, or modify `PATH`.
- **Verification discipline**: Exit code `0` alone is insufficient. Verify that the returned JSON `taskId` and `receipts` contents match the requested task, and distinguish genuinely empty evidence (`receipts: []`) from incorrect invocation (usage exit `1`) or an invalid workspace.
- Must record real execution evidence; never self-authorize PASS.
