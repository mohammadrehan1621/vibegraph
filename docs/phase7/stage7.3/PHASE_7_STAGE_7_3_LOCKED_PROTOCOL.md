# Phase 7, Stage 7.3 — Locked Final Operational Qualification Protocol

**Institution:** Rehan Quant Lab (RQL)  
**Founder:** Mohammad Rehan  
**Branch:** `feat/phase7-stage7.3-final-qualification`  
**Base Commit (Stage 7.2 Acceptance):** `fb9eb53d6030b6e651f563ce384866435bcc8505`  
**Zero Production Code Changes. Zero Sibling Repository Modifications.**

> This protocol is committed in its own immutable Git checkpoint **prior** to executing the final qualification harness.

## 1. Objective Acceptance Criteria
1. **Live MCP Runtime Census:** Spawn `node mcp-server/dist/index.js` over stdio, perform JSON-RPC `initialize` + `tools/list`, and record exact live registered tool names and count. (Static scanning does not substitute.)
2. **Clean Installation / Build Integrity:** Verify `mcp-server/package.json` and compiled `mcp-server/dist/*.js` integrity and hashes.
3. **End-to-End Engineering Lifecycle:** Execute real contract registration, source edit, subprocess verification, scoped evidence digest check, invalidation after relevant source change, and completion evaluation in an isolated disposable project.
4. **Failure & Recovery Negative Controls:** Verify failed command, missing/empty scope, stale evidence digest change, and interrupted operation `Map` visibility. Harness exits nonzero if any control fails.
5. **Defect Classification:** Only `P0` (critical security/integrity) and `P1` (release blocker) findings prevent operational acceptance. `P2`/`P3` enter the maintenance/research backlog.
