# VibeGraph — Pilot III Protocol Supplement v1.3 (Targeted Final Integrity Closure)

1. **Pre-Execution Acceptance Authorization**: `verifyAndRecordAcceptance` validates `scriptHash === PINNED_ACCEPTANCE_HASHES[stage]` **before** spawning any child process.
2. **Immutable Pinned Registry (No Caller Overrides)**: `PINNED_ACCEPTANCE_HASHES` is `Object.freeze`d; `expectedScriptHash` overrides are removed from all verification/confirmation APIs:
   - `STAGE_1`: `3EA1C10DDB8D17EC0125F0839F67F2F5F9B9537CA77434D15533DC490DBE877A`
   - `STAGE_2`: `4526C2E0036EE1A449428F2B5B6A7E039B4D64CBAECCFD9FCC6B44527AA1D63B`
   - `STAGE_2_REGRESSION`: `40B5018AB49EF7B43AB588FC6C33102E847523CFD330D41D4F22DA3FC59DE0AC`
3. **Stage 2 Regression**: `frozen-acceptance/stage2-regression-v1.3.test.mjs` verifies Stage 1 behavior preservation when `denyOverridesAllow` is omitted/false, `DENY` precedence when `true`, deterministic `summarizeAudit` with duplicate `ruleId`s, developer tests, and `MANIFEST.sha256`.
4. **Trust & Status**: Cooperative same-OS-identity trust limitation preserved; `actualVerifiedComplete: false`, `scientificSuperiorityClaimed: false`, `awaitingOperatorAuthorization: true`, `P2.5: NOT_ACTIVATED`.
