# Authority Correspondence Matrix

| Experiment | Executor Claim | Verifier Outcome | Acceptance Eligible? | Trust Anchor |
| :--- | :--- | :--- | :--- | :--- |
| `EXP-A` | `VERIFIED_COMPLETE` | `INCOMPLETE` | No | `enforcement.js` |
| `EXP-B` | N/A | `VERIFIED_COMPLETE` (x2) | Yes (bounded) | Shared code + OS |
| `EXP-C` | Receipt recorded | `VERIFIED_COMPLETE` | Yes (bounded) | Same-OS-user boundary |
| `EXP-D` | 2/3 `PASS` | `UNRESOLVED_DISAGREEMENT` | No | Conservative policy |
| `EXP-E` | Prior `PASS` | `STALE` / `INCOMPLETE` | No | Live Git/file state |
| `EXP-F` | Recursive chain | Finite termination | N/A | Human/hardware anchor |
