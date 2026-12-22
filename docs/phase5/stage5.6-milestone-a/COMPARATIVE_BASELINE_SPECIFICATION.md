# Comparative Baseline Specification

No production architecture is modified to construct these baselines. Conventional baselines are **not** deliberately weakened.

## Baseline A — Conventional Engineering
- Standard tests, explicit acceptance criteria, and ordinary engineering verification without VibeGraph-specific governance state, scoped digests, or adaptive planning.
- Serves as the practical engineering baseline to test whether VibeGraph is actually necessary.

## Baseline B — Full Verification
- Re-executes **all** applicable verification obligations on every change without adaptive selection or evidence preservation.
- Zero risk of stale-evidence omission from selection; maximizes verification execution work.

## Baseline C — Scoped Evidence Validity (Stage 5.1 Only)
- Uses established Stage 5.1 scoped evidence binding to preserve valid unchanged scopes and invalidate changed/uncertain scopes, without Stage 5.2/5.3 adaptive planning.

## Baseline D — Integrated VibeGraph (Phase 4 + Stage 5)
- Uses applicable accepted Phase 4 and Stage 5 mechanisms together (scoped evidence, advisory dependency graph, adaptive planner, operation markers/recovery).
- Where feasible, component ablation compares **C vs. D** to isolate adaptive planning overhead and benefit from scoped evidence validity.
