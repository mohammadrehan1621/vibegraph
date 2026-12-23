# VibeGraph — Operation and Maintenance Handbook (Concise)

1. **Installation:** `npm ci && npm run build` inside `mcp-server/`.
2. **Startup:** Configure MCP client to execute `node mcp-server/dist/index.js` over stdio.
3. **Standard Workflow:** `register_task_contract` → `get_next_authorized_action` → edit committed Git repo → `run_gate_check` → `validate_task_completion` → `get_task_state`.
4. **Data Custody:** All governance state lives locally in `.vibegraph/` inside the target project.
5. **Recovery:** Restart the MCP server process; persisted contracts and receipts reload from `.vibegraph/`.
6. **Licensing:** AGPL-3.0 on public distribution.
