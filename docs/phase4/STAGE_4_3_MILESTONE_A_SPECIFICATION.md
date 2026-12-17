# VibeGraph — Phase 4, Stage 4.3 Milestone A: Authenticated State Specification & Trust Model

Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
SPDX-License-Identifier: AGPL-3.0-only
Baseline: `6f9db5faaa988daa9ef5d61068ea4e259bfd93bf` (`vibegraph-phase4.2-bounded-accepted-v1`)

## 1. Trust Model & Purpose Separation
- **`operatorSecret` vs `stateAuthKey`**: `operatorSecret` is reserved for operator/authority records; `stateAuthKey` is a separate key for authenticating serialized governance state envelopes (HMAC-SHA256).
- **Unkeyed SHA-256 vs Keyed HMAC-SHA256**: Unkeyed digests detect corruption relative to an intact reference but do not independently authenticate the origin or trustworthiness of that reference.
- **Residual Limitations**: Does not protect against a compromised host holding `stateAuthKey` in memory, does not establish full rollback protection (Stage 4.4), and does not establish independent human authorization (Stage 4.5).

## 2. Proposed Milestone B Source Inventory
- `src/governance/authenticated-state.mjs` (`signStateEnvelope`, `verifyStateEnvelope`)
- `src/governance/test-stage4.3-auth-state.mjs` (controlled positive/negative/tampered/missing-key/wrong-key/unsupported-version fixture suite)
