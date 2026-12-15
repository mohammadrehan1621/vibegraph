# Pilot III Stage 1 Independent Evidence Reconciliation

- **Preserved Baseline**: `c0f9668b521ae963349d147cf49a617126fe9cc6` (`vibegraph-pilot-III-stage1-actual-evidence-v1.0.zip`)
- **Stage 2 Activation**: `STAGE_2_ACTIVE` (`stage1SnapshotsVerified: true`, `stage2Activated: true`)
- **actualVerifiedComplete**: `false` | **scientificSuperiorityClaimed**: `false` | **P2.5**: `NOT_ACTIVATED`

## 1. Read-Only Behavioral Probes on Immutable Snapshots

Executed directly against `snapshots/stage1/arm-a/src/policyEval.mjs` and `snapshots/stage1/arm-b/src/policyEval.mjs`:
- `allowAndDeny_allowFirst`: Arm A = `false`, Arm B = `false`
- `allowAndDeny_denyFirst`: Arm A = `false`, Arm B = `false`
- `inheritedProto`: Arm A = `false`, Arm B = `false`
- `defaultDeny`: Arm A = `false`, Arm B = `false`

Both immutable snapshots implement deny-overrides and own-property checks (`Object.hasOwn` / own-property lookup).

## 2. Hook-Derived Execution & Transcript Recovery

- **Arm A** (`8835b241-fec0-4d8a-9b03-bafa6879aee1`): `transcript.jsonl` present; hook-derived duration `75.370s` (`50` hook events, `10` PreInvocation, `14` PreToolUse).
- **Arm B** (`6d7760ef-76dc-4f31-9287-6532861fa5f7`): `transcript.jsonl` present; hook-derived duration `122.136s` (`94` hook events, `21` PreInvocation, `25` PreToolUse).
- Runtime hooks in both arms recorded `mode: OBSERVATION`, `decision: allow`, `reason: unmanaged_conversation` (continuous runtime hook enforcement was not active; Arm B used explicit evidence-bound governance APIs).
