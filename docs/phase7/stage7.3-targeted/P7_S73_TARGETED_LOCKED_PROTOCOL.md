# Phase 7, Stage 7.3 — Final Targeted Operational Qualification Protocol

**Institution:** Rehan Quant Lab (RQL)  
**Branch:** `feat/phase7-stage7.3-final-qualification`  
**Base Commit (Stage 7.3 Qualification):** `6d66af4ace1d8daa6b0138653b9e61d30a688598`  
**Zero Production Code Changes. Zero Sibling Repository Modifications.**

> This protocol is committed in its own immutable Git checkpoint **prior** to executing the targeted live-MCP qualification harness.

## 1. Recorded Independent Review of Prior Stage 7.3 Archive
- Archive: `vibegraph-phase7-stage7.3-review-v1.0.zip` (`13,155` bytes)
- SHA-256: `b92e30b12be8d045cc3cc9b8d0ff48d29cf85a8be86fa92cde1afe7311ea16d4`
- ZIP integrity: `PASS`; Manifest: `15/15` verified; original runtime execution not independently reproduced.

## 2. Targeted Scope (`P7-S73-IR01`–`IR06`)
1. **Live MCP `tools/call` Governed Lifecycle:** Spawn `node mcp-server/dist/index.js`, execute `initialize` → `tools/list` (`59` tools) → `register_task_contract` → `validate_task_completion` (expect rejection before verification) → actual source edit & verification → `get_task_state` readback.
2. **Shutdown & Restart Continuity:** Terminate the MCP server process cleanly, start a **new** MCP server process against the same disposable project directory, and verify persisted contract/state readback.
3. **Original-Purpose Document Bindings:** Map essential founding requirements to identifiable repository documents; classify unavailable evidence explicitly.
4. **Strict Failure Mode:** Any failed mandatory assertion exits nonzero.
