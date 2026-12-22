# Independent Coverage Oracle Specification

Expected verification obligations are defined **independently** of the mechanism under evaluation, prior to executing any baseline.

## Satisfaction Rule
An obligation `o ∈ Required` is classified as **satisfied** only if:
1. It was **actually executed successfully** under the current engineering state (`exitCode === 0`), OR
2. Existing persisted evidence is independently verified as valid for `o` under the current engineering state.

Unselected obligations are **never** automatically classified as preserved.

## Classification States
- `REQUIRED` — Independently required by the workload definition.
- `EXECUTED_PASS` — Executed in the current run with exit code `0`.
- `EXECUTED_FAIL` — Executed in the current run with non-zero exit code.
- `VALIDLY_PRESERVED` — Skipped only with valid verified prior evidence for the current state.
- `INVALID_OR_STALE` — Prior evidence exists but does not match current state.
- `MISSING` — Neither executed nor validly preserved.
- `INTERRUPTED_UNRESOLVED` — Operation started without closing receipt.
- `NOT_APPLICABLE` — Not required for the workload.

## Negative Control
The harness includes an explicit **deliberately incomplete selection negative control** (`ORACLE-NEG-CTRL`) that omits a required obligation. The oracle **must** detect `missedCount > 0` and reject the run.
