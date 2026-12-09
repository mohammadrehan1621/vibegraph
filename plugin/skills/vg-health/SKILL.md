---
name: vg-health
description: Check VibeGraph daemon and runtime health.
---

# vg-health

Check VibeGraph daemon and runtime health.

## Bound Mechanism
- Primary tool/command:
  `node "<plugin_root>/runtime/dist/cli.js" health "<projectDir>"`
- Resolve `<plugin_root>` from the actual installed `SKILL.md` location (`../../` relative to `<plugin_root>/skills/vg-health/SKILL.md`), not the target project working directory.
- Quote all absolute paths after resolution. Do not hardcode user-specific paths, install global executables, or modify `PATH`.
- **Verification discipline**: Exit code `0` alone is insufficient. Verify that the returned JSON `healthy` status and runtime fields match the requested `<projectDir>`.
- Must record real execution evidence; never self-authorize PASS.
