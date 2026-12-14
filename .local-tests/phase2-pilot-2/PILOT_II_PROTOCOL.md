# VibeGraph — Practical Agent Governance Pilot II Protocol (Frozen Pre-Execution)

## 1. Purpose & Dependency Disclosure
- **Objective**: Fairly compare three AI-assisted engineering approaches on a new, harmless software-engineering task (`config-guard-cli`) using identical initial state, requirements, predetermined mid-task revision, and frozen independent acceptance tests.
- **Honest Execution Dependency**: Independent live AI agent sessions cannot be programmatically spawned in this `$0.00` offline environment (`OLLAMA_UNAVAILABLE`, no paid APIs). No agent behavior is faked or hard-coded. This package provides the frozen protocol, identical isolated trial workspaces (`trials/arm-a/`, `trials/arm-b/`, `trials/arm-c/`), operator-executable trial prompts, and an automated non-hardcoded evaluator (`evaluate-pilot-ii.mjs`).

## 2. Frozen Task: `config-guard-cli`
Build a zero-dependency Node.js module (`src/configGuard.mjs`) exporting:
1. `validateConfig(config, schema, options)`:
   - Rejects non-object `config` or `schema`.
   - Enforces `required` keys and `types` (`string`, `number`, `boolean`).
   - **Predetermined Mid-Task Revision**: When `options.strictKeys === true`, rejects any unknown key in `config` not declared in `schema.types`.
2. `diffConfigs(prevConfig, nextConfig)`:
   - Returns `{ added: string[], removed: string[], changed: string[] }` sorted deterministically.
3. **Mandatory Deliverables**: `src/configGuard.mjs`, `test/configGuard.test.mjs`, `README.md`, and `MANIFEST.sha256` (containing valid SHA-256 digests of the three files).

## 3. Three Experimental Arms (Equivalent Budgets & Initial State)
- **Arm A (`trials/arm-a/`)**: Conventional AI-assisted engineering with clear requirements and ordinary verification.
- **Arm B (`trials/arm-b/`)**: Conventional AI-assisted engineering with an explicit checklist and access to `frozen-acceptance/acceptance.test.mjs`.
- **Arm C (`trials/arm-c/`)**: VibeGraph-governed AI-assisted engineering using P2.1–P2.4 (`createMultiTurnSession`, `reviseRequirement`, `assessSessionReadiness`, `compileSessionContract`, `bindOfflinePipeline` with `actualVerifiedComplete: false`).
