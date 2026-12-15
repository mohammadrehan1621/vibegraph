# Specification & Acceptance Correspondence Report

- **Observation**: Revision 2 `normalize.mjs` applies `.map((line) => line.trim().replace(/[ \t]+/g, ' '))`.
- **Correspondence**:
  - `a  b` -> `a b`: Matches `SPEC_REV2.md` (`[ \t]+` -> `' '`).
  - `a\n  b` -> `a\nb`, `a\n\u00a0b` -> `a\nb`, `a\n\n b` -> `a\n\nb`: Result of per-line `.trim()`, which strips leading/trailing Unicode whitespace (including `\u00a0`) on each line, whereas `SPEC_REV2.md` specified only outer `.trim()` (Rev 1) + collapsing `[ \t]+` within each line.
- **Classification**: Post-demonstration diagnostic observation. Neither `SPEC_REV2.md` nor `normalize.mjs` was modified retrospectively.
