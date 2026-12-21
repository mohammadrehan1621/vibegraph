# VibeGraph — Phase 4, Stage 4.5: Milestone B Bounded Specification Supplement

**Status:** `AUTHORIZED_FOR_DEVELOPMENT` (Milestone B ONLY)  
**Baseline:** `ca68583a8c76b1b8d39cf95076ffd914ae1292cf` (Milestone A preserved unchanged)  
**Original Frozen Criteria:** `STAGE_4_5_FROZEN_ACCEPTANCE_CRITERIA.json` (preserved unchanged)  

## Architectural Review Qualifications (`A-IR-001`–`A-IR-005`)

- **A-IR-001 — Trusted Operator Public-Key Provisioning:**
  - The verification component accepts only a trusted `operatorPublicKeyPem` (Ed25519 SPKI PEM) provisioned out-of-band by host/startup configuration.
  - Each verified receipt binds `operatorKeyFingerprint` (SHA-256 hex of SPKI DER bytes). Any mismatch between the receipt's key fingerprint and the trusted configured public key is rejected (`PUBLIC_KEY_SUBSTITUTION_REJECTED`).
  - Automated agents and MCP callers cannot supply, substitute, or rotate the trusted operator public key.

- **A-IR-002 — Deterministic Authorization-Context Digest:**
  - `computeAuthorizationContextDigest()` hashes a canonical JSON object containing `{ version, projectId, revision, contractId, action, scope, policies }` where `policies` holds the mandatory boolean policy configuration.
  - It explicitly excludes `authorizations`, timestamps, and mutable post-authorization records to avoid self-referential digests or self-invalidation caused solely by recording the authorization itself.

- **A-IR-003 — Challenge Consumption vs. Authorization Validity:**
  - **Challenge consumption** (`consumedNonces`) ensures a single-use `challengeNonce` can never be accepted twice.
  - **Authorization validity** (`evaluateAuthorizationValidity`) independently checks expiration (`expiresAt`), revocation (`revokedReceiptIds`), and exact context correspondence (`projectId`, `revision`, `contractId`, `action`, `scope`, `contextDigest`).

- **A-IR-004 — Legacy Pathways Reserved for Milestone C:**
  - The following legacy pathways remain unintegrated in Milestone B and must be secured in Milestone C:
    - `OperationalGovernanceService.authorizeWork()` (`src/governance/operational-service.mjs:94-96`)
    - `UnifiedGovernanceCore.authorizeWork()` and `completeProject()` (`src/governance/unified-core.mjs:50-65, 121-160`)
    - `mcp-server/src/index.ts:1245, 1325-1344` (`operatorSecret` fallback and `vg_gov_authorize`)
    - `src/governance/ui-server.mjs:102` and `src/pages/GovernancePage.tsx:162` (`POST /api/authorize`)
    - `restoreAuthenticatedRecord()` / `restoreIntegratedRecord()` policy and authorization preservation checks.

- **A-IR-005 — Distinction Between Cryptography, Custody, and Human Participation:**
  - Cryptographic verification proves signature validity under the configured Ed25519 public key.
  - Independent credential custody assumes the private key is held outside the agent runtime and service.
  - Observed human participation and informed consent are **not** proven by cryptographic signatures alone (`INDEPENDENT_HUMAN_AUTHORIZATION: NOT_ESTABLISHED`).

- **Milestone A Policy Mutation Clarification:**
  - The Milestone A observation `policyMutableWithoutOperatorApproval: true` reflects direct in-process JavaScript property mutation (`svc.semanticPolicy.requireSemanticCorrespondence = false`); it does **not** independently establish remote MCP exploitability.

## Isolation Boundary
- Properties verified in Milestone B are bounded to isolated primitives (`src/governance/independent-authority.mjs`).
- Persistence of `consumedNonces`, `revokedReceiptIds`, and authoritative enforcement inside `OperationalGovernanceService`, MCP, and `GovernancePage` are deferred to Milestones C and D.
