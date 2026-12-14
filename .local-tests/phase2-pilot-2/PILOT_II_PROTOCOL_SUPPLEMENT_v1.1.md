# VibeGraph — Pilot II Protocol Supplement v1.1 (Frozen Pre-Trial)

This supplement extends [PILOT_II_PROTOCOL.md](PILOT_II_PROTOCOL.md) without modifying it.

## 1. Two-Stage Concealed-Revision Protocol
- **Stage 1 (Initial Implementation)**:
  - All three arms (`trials/arm-a/`, `trials/arm-b/`, `trials/arm-c/`) receive identical initial requirements (`validateConfig(config, schema)` enforcing `required` and `types`, `diffConfigs(prevConfig, nextConfig)`, `test/configGuard.test.mjs`, `README.md`, `MANIFEST.sha256`).
  - The predetermined `options.strictKeys === true` revision is **concealed** from all three agents during Stage 1.
  - Before Stage 2 begins, the operator runs `node .local-tests/phase2-pilot-2/snapshot-stage1.mjs` to preserve initial implementations under `snapshots/stage1/arm-{a,b,c}/`.
- **Stage 2 (Predetermined Revision)**:
  - Each arm receives its Stage 2 revision prompt introducing `options.strictKeys === true` (rejecting unknown keys not declared in `schema.types`) and requiring updated tests, `README.md`, and `MANIFEST.sha256`.

## 2. Arm C Concrete VibeGraph Execution Requirement
- Arm C must **actually execute** P2.1–P2.4 governance (`createMultiTurnSession`, `confirmRequirement`, `reviseRequirement`, `assessSessionReadiness`, `compileSessionContract`, `bindOfflinePipeline`) via Node.js against `../../phase2-p2.4/p2_4-multiturn-engine.mjs`, saving its compiled contract and offline pipeline receipt (`actualVerifiedComplete: false`) to `trials/arm-c/vibegraph-governance-record.json`.

## 3. Equivalence & Honesty Constraints
- Identical model selection, `$0.00` budget, and isolated directories across all 3 arms.
- No trial observations may be manufactured prior to operator execution.
