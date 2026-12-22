# Existing Authority and Trust Boundary Map

| Authority Layer | Existing Implementation | Origin | Independently Verified? | Residual Trust Assumption |
| :--- | :--- | :--- | :--- | :--- |
| Execution authority | Agent + MCP `run_gate_check` | Host / agent | No | Agent chooses commands within contract |
| Evidence-generation authority | `.receipts.jsonl` + `.ops.jsonl` | Local Node process | Partial (SHA-256 hash) | Same-OS-user can modify disk |
| Verification authority | `enforcement.ts` (`computeTaskState`) | Deterministic code | Yes (within OS boundary) | Shared code & Node runtime |
| Authenticated state / recovery | Phase 4 Stages 4.3–4.4 | HMAC-SHA256 + anchor | Partial | Key custody on host |
| Independent authority | Phase 4 Stage 4.5 | External Ed25519 key | Partial (crypto valid) | Does not prove human presence |
| Acceptance authority | Founder + `STAGE_*_ACCEPTANCE.md` | Mohammad Rehan | Human judgment | External trust anchor |
