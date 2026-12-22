# Controlled Experiment Register (`VG-S55-MA-INDEPENDENT-AUTHORITY`)

| ID | Direction | Script Fixture | Observed Result |
| :--- | :--- | :--- | :--- |
| `EXP-A` | Self-attested completion | Agent claims `VERIFIED_COMPLETE` with failing code & no receipt | Independent process returned `INCOMPLETE` (`disagreementDetected: true`) |
| `EXP-B` | Separate-process evaluation | Two child processes run `enforcement.js` on same fixture | Identical `VERIFIED_COMPLETE` (reproducibility ≠ epistemic independence) |
| `EXP-C` | Authority separation | Executor → Receipt → Independent verifier → Acceptance | Blocked unsupported acceptance in fixture (same-OS-user boundary remains) |
| `EXP-D` | Conflicting authority | `evalStrict: INCOMPLETE` vs two `PASS` evaluators | `UNRESOLVED_DISAGREEMENT` (no majority vote) |
| `EXP-E` | Evidence limitations | Source mutated after `PASS` receipt | `INCOMPLETE` / `STALE` |
| `EXP-F` | Recursive authority | Trace verifier chain | Terminates at `hardware_and_human_trust_anchor` |
