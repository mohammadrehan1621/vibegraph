# VibeGraph — Phase 4, Stage 4.5: Independent Authority
## Milestone A — Empirical Investigation, Architectural Trust Model and Frozen Acceptance Criteria

**Status:** `AUTHORIZED_FOR_DEVELOPMENT` (Milestone A ONLY)  
**Founder & Chief Architect:** Mohammad Rehan  
**Organization:** Rehan Quant Lab  
**Date:** 2026-12-21  
**Baseline:** `82b51a105d95fc4f28bd5a175c1568efbf132670` (acceptance commit `f61cf42e4a33c9b41b074a44340e514359db5749`, tag `vibegraph-phase4.4-bounded-accepted-v1`)  
**MCP Tool Inventory:** `52` tools (preserved)  

---

## 1. Roadmap Recovery & Continuity
- **`docs/phase4/PHASE_4_ARCHITECTURAL_ROADMAP.md`**: Lists Stage 4.5 as **Independent Authority**, following Stage 4.1 (Semantic Governance Integrity), Stage 4.2 (Verification Coverage), Stage 4.3 (Authenticated State), and Stage 4.4 (Trusted Recovery), and preceding Stage 4.6 (Prospective Recursive Governance) and Stage 4.7 (Integrated Architectural Qualification).
- **`docs/phase4/PHASE_4_EMPIRICAL_FOUNDATION.md`**: Records Observation A (ANOMESHDB source-state mismatch), Observation B (configured gates passing with independent-review deficiencies), and Observation C (VibeGraph Stage 3.4 Milestone D where `SCRIPTED_DEMO` authorization allowed completion despite intent-to-contract mismatch).

---

## 2. Existing Authorization Boundary Inventory
- **`src/governance/operational-service.mjs:94-96`**: `authorizeWork(params)` forwards directly to `this.engine.core.authorizeWork(params)`, bypassing `this.engine.authority`.
- **`src/governance/authoritative-core.mjs:16-20`**: Instantiates `LifecycleGovernanceAuthority` with `operatorSecret` and `expectedOperatorId`, but neither `OperationalGovernanceService.authorizeWork()` nor `UnifiedGovernanceCore.completeProject()` invokes it.
- **`src/governance/unified-core.mjs:50-65`**: Accepts any non-empty `operatorId` and `scope`, defaults `mode` to `'COOPERATIVE_HUMAN_APPROVAL'`, performs zero secret/signature/challenge/expiration checks, and sets `valid: true`.
- **`src/governance/unified-core.mjs:122-124`**: `completeProject()` checks only `a.valid && a.revision === this.state.revision && a.contractId === this.state.contractId`.
- **`mcp-server/src/index.ts:1245`**: Hardcoded fallback secret `'vibegraph-stage3.2-local-secret'`.
- **`mcp-server/src/index.ts:1325-1344`**: `vg_gov_authorize` allows any MCP caller (including an automated agent) to record arbitrary `operatorId`, `scope`, and `mode`.
- **`src/governance/ui-server.mjs:102` & `src/pages/GovernancePage.tsx:162`**: Forward `POST /api/authorize` with `mode: 'SCRIPTED_DEMO'` and no operator challenge/signature verification.

---

## 3. Empirical Baseline Results (`src/governance/test-stage4.5-baseline.mjs`)
Executed under Node.js (exit code `0`) in an isolated temp workspace:
- `claimedOperatorWithoutSecretCompletes: true` (`ALL_MANDATORY_CONDITIONS_VERIFIED`) — an automated caller claiming `Mohammad Rehan` with `mode: 'COOPERATIVE_HUMAN_APPROVAL'` and no secret, signature, or challenge passed completion.
- `mismatchedOperatorAndScriptedDemoCompletes: true` (`ALL_MANDATORY_CONDITIONS_VERIFIED`) — `'Unverified-Automated-Agent'` with `scope: 'UNREQUESTED_SCOPE'` and `mode: 'SCRIPTED_DEMO'` passed completion.
- `engineAuthorityUsedByAuthorizeWork: false` — `authority.json` was never created.
- `hasCryptographicSignature: false`, `hasChallengeNonce: false`, `hasExpiration: false`.
- `revisionInvalidatedPriorAuth: true`, `reviseBlocksCompletion: true` (`ACTIVE_AUTHORIZATION_REQUIRED`).
- `policyMutableWithoutOperatorApproval: true`.

---

## 4. Independent Authority Trust Model
1. **Claimed identity**: Caller-supplied string (e.g., `operatorId: "Mohammad Rehan"`). Zero assurance.
2. **Authenticated identity**: Proof of possession of a credential associated with an identity (e.g., operator public key / Ed25519 signature).
3. **Cryptographically authenticated authorization**: Signed approval receipt binding operator key, `projectId`, `revision`, `contractId`, `action`, `scope`, `stateDigest`, `challengeNonce`, `issuedAt`, and `expiresAt`.
4. **Independently controlled operator approval**: Private signing key held *outside* the agent's runtime, environment variables, MCP inputs, and workspace files. The agent can *request* a challenge (`createAuthorizationChallenge`) but cannot *sign* the receipt.
5. **Actual human participation and informed consent**: Cryptographic signatures prove key possession, **not** human comprehension or absence of coercion/delegation. True human participation remains an explicit operational/governance boundary (`INDEPENDENT_HUMAN_AUTHORIZATION` is only established bounded to the key-custody assumption).

### Key Threat Distinctions
- **Credential separation**: Agent/service holds only the **public key** (`operatorPublicKey`). Only the independent operator process/tool holds the **private key** (`operatorPrivateKey`).
- **Replay & substitution defense**: Single-use random `challengeNonce` bound to `(projectId, revision, contractId, action, scope, stateDigest)` with bounded `expiresAt` and explicit revocation support.
- **Demo vs. Independent Authority**: `SCRIPTED_DEMO` remains explicitly labeled and **cannot** satisfy completion when `requireIndependentAuthority` is enabled.
- **Out-of-scope**: Compromised operator device holding the private key, compromised host OS replacing the verifier binary or public key, and coerced/uninformed human sign-off.

---

## 5. Architectural Alternatives & Selection
| Alternative | Assessment | Verdict |
|---|---|---|
| **Asymmetric Ed25519 (Node `node:crypto`) + Single-Use Challenge Receipts** | Built into Node.js (zero external deps); service holds only public key; operator signs offline/out-of-band; supports exact binding, expiration, revocation, and fail-closed verification | **Selected** |
| Shared HMAC `operatorSecret` | Violates credential separation: service/agent environment must hold the same secret used to verify, enabling self-signing if exposed | Rejected |
| External OAuth / Hardware HSM / Cloud KMS | Adds external infrastructure, paid dependencies, and violates local-first zero-external-dep constraint | Rejected |

Selected minimal architecture keeps **`OperationalGovernanceService`** as the single authoritative state owner, introducing an independent module `src/governance/independent-authority.mjs` (Milestone B) that uses `node:crypto` Ed25519 key pairs and single-use challenge receipts.

---

## 6. Prospective Milestone Plan (B–E)
- **Milestone A (Current):** Empirical investigation, trust model, architecture selection, and frozen `S45-01`–`S45-04` criteria.
- **Milestone B:** Independent Ed25519 authority & challenge-receipt primitives (`src/governance/independent-authority.mjs` + unit fixtures).
- **Milestone C:** Authoritative integration into `OperationalGovernanceService` (`requireIndependentAuthority` policy, challenge issuance, receipt submission, revocation, `completeProject` enforcement, policy-downgrade blocking, Stage 4.4 recovery integration).
- **Milestone D:** Operational MCP/UI integration (read-only authority status, request challenge, submit signed receipt — never accepting or storing private keys) and live Playwright/MCP qualification.
- **Milestone E:** Final clean-source qualification, traceability matrix, archive, and bounded acceptance preparation.

---

## 7. Mandatory Status
- `STAGE_4_1: ACCEPTED_BOUNDED`
- `STAGE_4_2: ACCEPTED_BOUNDED`
- `STAGE_4_3: ACCEPTED_BOUNDED`
- `STAGE_4_4: ACCEPTED_BOUNDED`
- `STAGE_4_5: AUTHORIZED_FOR_DEVELOPMENT`
- `STAGE_4_5_ACCEPTANCE: NOT_ACCEPTED`
- `INDEPENDENT_HUMAN_AUTHORIZATION: NOT_ESTABLISHED`
- `FULL_OPERATIONAL_RESTART_DURABILITY: NOT_ESTABLISHED`
- `RELEASE_AUTHORIZED: false`
- `actualVerifiedComplete: false`
- `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`
