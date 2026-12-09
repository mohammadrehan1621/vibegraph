# 05 — Execution and Data Flow

1. Visual Node Graph (`src/engine/compiler.ts`) compiles to `AGENTS.md` / `CLAUDE.md` / `SKILL.md`.
2. `run_gate_check` executes shell commands in `projectDir` with `timeoutMs` and `maxOutputBytes` guardrails.
3. Results append to `.vibegraph/run-history.json`.
