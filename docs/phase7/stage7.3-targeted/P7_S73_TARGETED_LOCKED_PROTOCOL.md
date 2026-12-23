# Phase 7, Stage 7.3 — Final Targeted Operational Qualification Protocol

**Institution:** Rehan Quant Lab (RQL)  
**Branch:** `feat/phase7-stage7.3-final-qualification`  
**Base Commit (Stage 7.3 Qualification):** `6d66af4ace1d8daa6b0138653b9e61d30a688598`  
**Zero Production Code Changes. Zero Sibling Repository Modifications.**

> This protocol is committed in its own immutable Git checkpoint **prior** to executing the targeted harness.

## 1. Independent Verification of Prior Stage 7.3 Archive
- Archive: `vibegraph-phase7-stage7.3-review-v1.0.zip` (`13,155` bytes)
- SHA-256: `b92e30b12be8d045cc3cc9b8d0ff48d29cf85a8be86fa92cde1afe7311ea16d4`
- ZIP integrity: `PASS`; Manifest: `15/15` independently verified.
- Harness and qualification documents inspected; original runtime execution not independently reproduced.

## 2. Targeted Qualification Scope (`P7-S73-IR01`–`IR06`)
1. **Clean installation & build check (`IR01`):** Run documented install/build in an isolated clean temporary copy without reusing existing `node_modules` or `dist`, or explicitly document offline/environment constraints if network install is blocked.
2. **Live MCP `tools/call` governed lifecycle (`IR02`):** Spawn `mcp-server/dist/index.js` over stdio and execute `register_task_contract` → `get_next_authorized_action` → reject premature `validate_task_completion` → actual source modification → `run_gate_check` → `validate_task_completion` → `get_task_state`.
3. **Shutdown, restart & state recovery (`IR03`):** Terminate the MCP server process, spawn a fresh second MCP server process against the same disposable project, and verify `get_task_state` recovers the preserved contract/state.
4. **Original-purpose traceability (`IR04`):** Bind essential requirements to identifiable historical repository documents.
5. **Nonzero exit on assertion failure (`IR05`):** Harness exits nonzero if any mandatory assertion fails.
6. **Defect vs. qualification gap classification (`IR06`):** Only unresolved `P0`/`P1` defects block final operational acceptance.
