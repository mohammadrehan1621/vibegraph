# Phase 5 — Mechanism Correspondence Matrix

| Mechanism | Input Contract | Output Contract | Executable Qualification | Known Limitation |
| :--- | :--- | :--- | :--- | :--- |
| `evaluateScopedEvidence` | `(projectDir, { inputs: string[] })` | `{ supported, scopedDigest, ... }` | `run_s56_md_qualified.mjs` (`7/7` pass) | Static local dependency model only |
| `buildDependencyGraph` | `{ nodes[{id,kind,label}], edges[{from,to,type,certainty}] }` | Immutable graph + `graphDigest` | Stage 5.2 + Stage 5.6 MD | Advisory only; declared completeness |
| `buildVerificationPlan` | `{ graph, changedNodes, obligations[{gateId,...}], evidenceStates }` | Advisory plan object | Stage 5.3 + Stage 5.6 MD | `S56-Q01` / `S56-Q02` (`bound=false`) |
| `getInFlightOperations` | `(projectDir, taskId)` | `Map<string, op>` | Stage 5.4 + Stage 5.6 MD (`POS_MAP=true`) | `FR54-Q01`–`FR54-Q04`, `S56-Q07` |
| `independent-authority.mjs` | Ed25519 SPKI public key, single-use challenge, receipt | Verified approval / rejection | `src/governance/test-stage4.5-authority.mjs` (`EXIT_CODE=0`) | `S55-Q01`–`S55-Q04` |
