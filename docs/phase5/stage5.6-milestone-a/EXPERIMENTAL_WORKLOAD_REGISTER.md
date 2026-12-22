# Experimental Workload Register

All workloads use benign, isolated, reproducible fixtures with independently defined expected verification obligations. Both **favorable** and **unfavorable** workloads are included.

| ID | Category | Description | Favorability | Independently Required Obligations |
| :--- | :--- | :--- | :--- | :--- |
| **W01** | Small localized change | Single leaf module edit (`module-a`) | Favorable to C/D | `gate-a` only |
| **W02** | Cross-component change | Shared core module edit (`core`) | Neutral / broad | `gate-a`, `gate-b`, `gate-core` |
| **W03** | Documentation-only change | README/markdown edit with zero code changes | Favorable to C/D | `gate-docs` (or none of code gates) |
| **W04** | Broad verification change | Global config/build change | Unfavorable to D (overhead only) | All (`gate-a`, `gate-b`, `gate-core`, `gate-docs`) |
| **W05** | Missing/stale evidence | Required receipt absent or hash mismatch | Effectiveness control | Must re-execute & reject prior claim |
| **W06** | Actual functional failure | Intentional assertion failure in `module-a` | Negative control | Must detect failure & reject acceptance |
| **W07** | Interrupted verification | Operation started without closing receipt | Recovery control | Must remain unresolved; no silent completion |
| **W08** | Unchanged engineering state | No files modified since prior valid run | Favorable to C/D | `0` new code executions (preserve valid) |
| **W09** | Dependency uncertainty | Dynamic/unresolvable import marker | Conservative fallback | All affected/all gates (fail-safe) |
| **W10** | Full verification cheaper | Tiny fast test suite where planning overhead > runtime | Unfavorable to D | All (tests whether B beats D on wall-clock) |
