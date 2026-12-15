# Pilot III Final Actual Execution Report

- **Phase**: `FINAL_EVALUATION` (`trial-phase-record.json`)
- **Model**: `Gemini 4 Hydrogen` (`Medium` reasoning, Single agent)
- **actualVerifiedComplete**: `false` | **scientificSuperiorityClaimed**: `false` | **P2.5**: `NOT_ACTIVATED`

## Independent Stage 2 Verification Results

| Arm | Unit Tests | STAGE_1 | STAGE_2 | STAGE_2_REGRESSION | Manifest |
| --- | --- | --- | --- | --- | --- |
| Arm A (Conventional) | `8/8` PASS (exit `0`) | `6/6` PASS | `7/7` PASS | `6/6` PASS | `true` |
| Arm B (VibeGraph-Governed) | `9/9` PASS (exit `0`) | `6/6` PASS | `7/7` PASS | `6/6` PASS | `true` |

## Stage 2 Snapshots & Governance

- `stage2-snapshot-sha256.csv`: `12` entries captured across `snapshots/stage2/arm-a` and `snapshots/stage2/arm-b`.
- Arm B Governance Export: `.vibegraph/pilot3-stage2-session.json` (`mt-66156cd0-d6d1-4415-8e26-c322ece0f793`, `contractHash: B7A214A6467DD2FE9639D8636D3B92CD284906876605B0C7DAB86608F74E968E`, `requirementReadiness: ENGINEERING_READY`, `verifiedSoftwareAcceptance: true`, `actualVerifiedComplete: false`).
