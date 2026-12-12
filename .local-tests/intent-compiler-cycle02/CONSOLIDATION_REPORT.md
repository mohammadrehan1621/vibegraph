# VibeGraph Cycle 02 — Experimental Runtime Consolidation v1.0

**Classification**: `CYCLE02_EXPERIMENTAL_BASELINE_CANDIDATE` (pending independent review)  
**Branch**: `feat/intent-compiler-cycle02-m1-m2`  
**Expenditure**: `\$0.00` (Phase Two inactive; `OBSERVATION` mode, `master`, Phase Zero/One, MCP `v0.2.1`, and 28 canonical tools preserved)

## 1. Engineering Acceptance Boundaries
| Capability Area | Readiness Classification | Notes |
|---|---|---|
| Offline synthetic experimentation | `CANDIDATE_READY` | Deterministic mocks & child-process `SIGKILL` timeout |
| Recorded-response replay | `CANDIDATE_READY` | Strict `replay` mode; missing fixture throws |
| Experimental session recovery | `CANDIDATE_READY` | Single-process generation monotonicity & active-budget restore |
| Resource accounting | `CANDIDATE_READY` | `maxInvocations`, `maxCumulativeTokens`, no reasoning double-count |
| Evidence export & observability | `CANDIDATE_READY` | Defensive `structuredClone`, `CALLER_ANNOTATION` separation, recursive redaction |
| Local-provider compatibility | `INTERFACE_ONLY` | Adapter contract verified with synthetic mocks |
| Live external-provider execution | `BLOCKED` | Requires operator auth, credentials, M-02/M-08 calibration |
| Production integration | `BLOCKED` | Requires Phase Two activation & independent review |

## 2. Deferred Dependencies (Unresolved)
- Exclusive cross-process execution ownership, durable cross-process recovery, external-action reconciliation, **M-02** (question ranking), **M-08** (provenance calibration).
