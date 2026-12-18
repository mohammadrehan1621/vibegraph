# VibeGraph — Phase 4, Stage 4.4: Trusted Recovery
## Milestone A — Empirical Investigation, Trust Model and Frozen Acceptance Criteria

**Status:** `AUTHORIZED_FOR_DEVELOPMENT` (Milestone A)  
**Founder & Chief Architect:** Mohammad Rehan  
**Organization:** Rehan Quant Lab  
**Date:** 2026-12-18  

---

## 1. Fundamental Investigative Distinctions
- **Authenticity (Stage 4.3):** HMAC-SHA256 verification proves an envelope was produced by a holder of `stateAuthKey` for `projectId`.
- **Current-State Correspondence (Stage 4.3):** Canonicalized payload comparison proves `lastAuthenticatedEnvelope` matches the live in-memory state.
- **Freshness:** Proves a state or envelope is the latest legitimate state rather than a valid older snapshot.
- **Historical Continuity:** Hash-linked or monotonic sequence chain connecting prior states to the current state.
- **Persistence Integrity:** Atomic write/rename and checksum verification ensuring persisted files are not torn or truncated.
- **Recoverability:** Ability to reconstruct authoritative state after process restart or interruption.
- **Recovery Authority:** The trust anchor (e.g., monotonic continuity anchor + `stateAuthKey`) that decides which candidate is eligible for recovery.

---

## 2. Existing Architecture Inventory
- **`src/governance/operational-service.mjs`**: Single authoritative state owner (`OperationalGovernanceService`). Holds `this.engine` (`AuthoritativeGovernanceEngine`), `this.authSequence` (in-memory, initialized to `0`), `this.lastAuthenticatedEnvelope`, `this.stateAuthKey`, and `this.authPolicy`.
- **`src/governance/authenticated-state.mjs`**: Provides `signStateEnvelope` and `verifyStateEnvelope` (HMAC-SHA256 over canonical JSON). Stateless; does not track sequence or freshness across calls.
- **`src/governance/authoritative-core.mjs`**: Persists `unifiedStatePath` and `authorityStatePath`, and reconstructs state via `restoreIntegratedRecord`.
- **`src/governance/ui-server.mjs` & `mcp-server/src/index.ts`**: Thin HTTP/MCP adapters forwarding to `OperationalGovernanceService` (49 MCP tools).

---

## 3. Controlled Empirical Baseline (`src/governance/test-stage4.4-baseline.mjs`)
Executed under Node.js (exit code `0`):
- `olderAuthenticatedRecordRollbackAllowed: true` — Restoring `envRev1Seq1` (`revision: 1, sequence: 1`) over `envRev2Seq2` (`revision: 2, sequence: 2`) succeeded. Stage 4.3 authenticates envelopes but does not enforce monotonic freshness.
- `restartedServiceInitialized: false`, `restartedAuthSequence: 0` — A newly instantiated `OperationalGovernanceService` starts uninitialized with `authSequence === 0` and does not automatically recover from persisted state.
- `missingKeyError: "AUTHENTICATED_RESTORE_REJECTED:MISSING_STATE_AUTH_KEY"` — Missing `stateAuthKey` fails closed.

---

## 4. Trust Model & Threat Boundaries
- **Trusted:** `stateAuthKey` (confidentiality/integrity), local process memory during execution, and an independently maintained local **continuity anchor** (e.g., monotonic `sequence`/`revision` + envelope hash log) when protected from silent co-rollback.
- **Untrusted / Failure Modes:**
  - *Accidental interruption / torn writes:* Mitigated by atomic temp-file write + rename.
  - *Stale/older authenticated envelope replay:* Mitigated by monotonic `(revision, sequence)` and hash-chain verification against the continuity anchor.
  - *Out-of-scope (NOT claimed):* Compromised host OS/root attacker who can simultaneously roll back both persisted state and the local continuity anchor, or independent human authorization (Stage 4.5).
- **Fail-Closed Rule:** When continuity or authenticity cannot be established, recovery must reject and preserve existing state without mutating memory or disk.

---

## 5. Architectural Alternatives & Proposed Design
| Candidate | Suitability | Complexity | Verdict |
|---|---|---|---|
| **Monotonic Continuity Anchor + Atomic Checkpoint Persistence** | High: tracks `lastAcceptedRevision`, `lastAcceptedSequence`, `lastEnvelopeHash` atomically | Low | **Selected** |
| External Distributed Ledger / DB | Overkill; violates local-first zero-external-dep constraint | High | Rejected |
| Unanchored `fs.writeFileSync` | Vulnerable to torn writes and silent rollback | Low | Rejected |

---

## 6. Frozen Acceptance Criteria (`S44-01`–`S44-04`)

### `S44-01` — Monotonic Freshness & Rollback Rejection
- **Property:** Recovery rejects any authenticated envelope with `(revision, sequence)` strictly older than the continuity anchor.
- **Preconditions:** Continuity anchor initialized at `(rev 2, seq 2)`.
- **Procedure:** Attempt `restoreAuthenticatedRecord` with valid `envRev1Seq1`.
- **Expected Outcome:** Rejected with `STALE_OR_ROLLBACK_REJECTED`; state and anchor unchanged.
- **Failure Condition:** Older envelope is accepted.
- **Boundary:** Local continuity anchor; does not protect against a compromised host rolling back the anchor itself.

### `S44-02` — Process Restart & Sequence Continuity
- **Property:** After process restart, a new `OperationalGovernanceService` recovers the latest valid state and preserves monotonic `authSequence` (`>= lastAcceptedSequence`).
- **Preconditions:** Valid authenticated checkpoint persisted with `sequence: 2`.
- **Procedure:** Instantiate a new `OperationalGovernanceService` and invoke recovery.
- **Expected Outcome:** State restored to `rev 2`, `authSequence` continues from `2` (next export is `3`).
- **Failure Condition:** `authSequence` resets to `0` or state remains uninitialized.
- **Boundary:** Bounded to local persisted checkpoint + continuity anchor.

### `S44-03` — Atomic Persistence & Corruption Rejection
- **Property:** Corrupted or truncated recovery candidates are rejected without mutating existing valid state or anchor.
- **Preconditions:** Valid state and anchor on disk; corrupted candidate supplied.
- **Procedure:** Attempt recovery from corrupted JSON/envelope.
- **Expected Outcome:** Rejected fail-closed; before-and-after file SHA-256 hashes match.
- **Failure Condition:** Partial mutation or uncaught crash.
- **Boundary:** Local filesystem atomicity.

### `S44-04` — Fail-Closed Absence of Trustworthy Candidate
- **Property:** When no valid authenticated candidate exists (e.g., missing key, missing anchor/state), recovery fails closed.
- **Preconditions:** Missing `stateAuthKey` or missing recovery candidate.
- **Procedure:** Invoke recovery.
- **Expected Outcome:** Explicit rejection (`RECOVERY_UNAVAILABLE` or `MISSING_STATE_AUTH_KEY`), `initialized: false`.
- **Failure Condition:** Unauthenticated state loaded as trusted.
- **Boundary:** Local recovery boundary.

---

## 7. Prospective Milestone Progression
- **Milestone A (Current):** Investigation, trust model, and frozen acceptance criteria.
- **Milestone B:** Recovery and freshness primitives (`continuity-anchor.mjs` + atomic persistence).
- **Milestone C:** Authoritative recovery integration into `OperationalGovernanceService`.
- **Milestone D:** Operational MCP/UI and controlled failure qualification.
- **Milestone E:** Final qualification and bounded acceptance.

---

## 8. Mandatory Status
- `STAGE_4_1: ACCEPTED_BOUNDED`
- `STAGE_4_2: ACCEPTED_BOUNDED`
- `STAGE_4_3: ACCEPTED_BOUNDED`
- `STAGE_4_4: AUTHORIZED_FOR_DEVELOPMENT`
- `STAGE_4_4_ACCEPTANCE: NOT_ACCEPTED`
- `AUTHENTICATED_STATE: ESTABLISHED_BOUNDED`
- `CURRENT_STATE_CORRESPONDENCE: ESTABLISHED_BOUNDED`
- `VERIFICATION_COVERAGE_INTEGRITY: PARTIAL`
- `INTENT_CONTRACT_SEMANTIC_INTEGRITY: PARTIAL`
- `FRESHNESS_AND_ROLLBACK_PROTECTION: NOT_ESTABLISHED`
- `TRUSTED_RECOVERY: NOT_ESTABLISHED`
- `INDEPENDENT_HUMAN_AUTHORIZATION: NOT_ESTABLISHED`
- `FULL_OPERATIONAL_RESTART_DURABILITY: NOT_ESTABLISHED`
- `RELEASE_AUTHORIZED: false`
- `actualVerifiedComplete: false`
- `SCIENTIFIC_SUPERIORITY: NOT_ESTABLISHED`
