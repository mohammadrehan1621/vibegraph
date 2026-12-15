# VibeGraph — Pilot III Protocol Supplement v1.2 (Final Activation)

1. **Mandatory Verification Constraints**: `validateBoundEvidence`, `confirmRequirementWithAcceptance`, and `assessThreeLayerStatus` require `expectedStage`, `expectedTargetDir`, and pinned acceptance-suite SHA-256 hashes (`PINNED_ACCEPTANCE_HASHES`).
2. **Filesystem Isolation Limitation**: Separate working directories (`trials/arm-a`, `trials/arm-b`) do not provide OS-level isolation; same-user filesystem access remains a documented trust boundary.
3. **Stage-Specific Release**: Stage 2 prompts and `acceptance.test.mjs` must not be exposed until `snapshot-stage1.mjs` completes and seals `stage1-snapshot-sha256.csv`.
