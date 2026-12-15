# Pilot III Limitations & Threats to Validity

1. **Cooperative Same-OS-Identity Isolation**: Both arms ran under Windows user `rehan` without OS-enforced container/VM/ACL isolation.
2. **Single Paired Trial (`n = 1`)**: Cannot support general scientific superiority claims (`scientificSuperiorityClaimed: false`).
3. **Runtime Hook Mode**: Runtime hooks recorded `OBSERVATION` / `allow` / `unmanaged_conversation`; governance enforcement in Arm B relied on explicit API invocation rather than continuous runtime hook blocking.
4. **Unobserved Operator Metrics**: Operator-side wall-clock durations and Stage 2 raw transcripts not separately attached remain `NOT_OBSERVED` where not present in coordinator logs.
