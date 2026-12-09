---
name: vg-chaos
description: Run adversarial verification and failure checks.
---

# vg-chaos

Run adversarial verification and failure checks.

## Bound Mechanism
- Primary tool/command:
  `node "<plugin_root>/scripts/test_enforcement_engine.mjs"`
- Resolve `<plugin_root>` from the actual installed `SKILL.md` location (`../../` relative to `<plugin_root>/skills/vg-chaos/SKILL.md`), not the target project working directory.
- Quote all absolute paths after resolution. Do not depend on an external development repository or global `PATH` modification.
- **Verification discipline**: Verify exit code `0` AND `passed === total` in the JSON output. Any failed assertion exits non-zero.
- Must record real execution evidence; never self-authorize PASS.
