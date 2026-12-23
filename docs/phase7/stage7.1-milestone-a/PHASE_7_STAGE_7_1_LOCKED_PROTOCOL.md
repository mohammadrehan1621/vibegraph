# Phase 7, Stage 7.1 — Milestone A: Locked Investigation Protocol

**Institution:** Rehan Quant Lab (RQL)  
**Branch:** `feat/phase7-stage7.1-milestone-a`  
**Base Commit (Phase 6 Acceptance):** `9fa794d4b215aa5626bd02271ee7d88bab62ec68`  
**Zero Production Code Changes. Zero Sibling Repository Modifications.**

> This protocol is committed in its own immutable Git checkpoint **prior** to executing the inspection and operational baseline harness.

## 1. Objective
Establish how VibeGraph's existing architecture is actually implemented, callable, tested, utilized, and independently qualified — distinguishing each of those classifications explicitly — and execute representative isolated operational baselines.

## 2. Classification Taxonomy
Every inspected component is classified separately across:
- `implemented`: Source file exists in the repository.
- `callable`: Compiled/exported entry point is importable or registered.
- `tested`: Has an associated executable test or research script.
- `practicallyUtilized`: Used in ordinary workflow execution (as opposed to research-only).
- `independentlyQualified`: Qualification status from accepted Phase 4–6 records (never upgraded here).

## 3. Baseline Measurements
Executed in isolated temporary directories using real accepted compiled modules:
- Execution success/failure (`exitCode`), wall-clock time (`ms`), parent-process RSS delta (`bytes`), and storage bytes written.
- Unavailable metrics (e.g., total process-tree CPU, live AI token consumption, multi-repo adoption telemetry) are explicitly recorded as `UNAVAILABLE`.

## 4. Boundaries
- Zero production code changes; no new production subsystems or MCP tools.
- No access to or modification of `ANOMESHDB`, `RQLSecurity`, or commercial desktop repositories.
- Private archive remote (`archive`) exclusively.
