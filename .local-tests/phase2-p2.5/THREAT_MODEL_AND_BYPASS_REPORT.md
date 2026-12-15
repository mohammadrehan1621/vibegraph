# Phase 2.5 Threat Model & Bypass Investigation

- **Trust Boundary**: Cooperative Antigravity runtime hooks (`PreToolUse`, `PreInvocation`) running under the same Windows OS user identity (`rehan`).
- **Enforced in Phase 2.5**:
  - Fail-closed `deny` on missing/corrupted/expired/mismatched managed bindings.
  - Rejection of `SCRIPTED_DEMO` and `agent` self-confirmation in managed sessions.
  - Rejection of silent domain/intent substitution (`UNAUTHORIZED_DOMAIN_SUBSTITUTION`).
  - Rejection of frozen acceptance edits and prohibited commands (`rm -rf`, `git push`, `del /s`).
- **Explicit Non-OS-Isolation Limitation**: Cooperative hooks cannot prevent direct OS-level shell/filesystem writes outside the hook-mediated runtime.
