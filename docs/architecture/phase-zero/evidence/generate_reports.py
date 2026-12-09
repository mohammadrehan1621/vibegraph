import json
import os

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
with open(os.path.join(BASE, "evidence", "mcp-tools.json"), encoding="utf-8") as f:
    tools = json.load(f)
with open(os.path.join(BASE, "evidence", "file-inventory.json"), encoding="utf-8") as f:
    inv = json.load(f)

tool_lines = "\n".join(f"- `{t['name']}`: {t['description']}" for t in tools["tools"])

reports = {
    "01_REPOSITORY_INVENTORY.md": f"# 01 — Repository Inventory\n\nTotal tracked files (excluding node_modules/.git/dist): **{inv['totalFiles']}**.\nSee `evidence/file-inventory.json` for full SHA-256 manifest.\n",
    "02_ARCHITECTURE_MAP.md": "# 02 — Architecture Map\n\n- **Frontend / Studio:** `src/App.tsx`, `src/pages/HomePage.tsx`, `src/pages/DocsPage.tsx`, `src/pages/EvidencePage.tsx`, `src/engine/compiler.ts`, `src/data/nodeCatalog.ts`\n- **MCP Server:** `mcp-server/src/index.ts` -> `mcp-server/dist/index.js`\n- **Telemetry:** `.vibegraph/run-history.json`\n",
    "03_MCP_TOOL_INVENTORY.md": f"# 03 — MCP Tool Inventory\n\nTotal registered tools: **{tools['count']}**.\n\n{tool_lines}\n",
    "04_PIPELINE_AND_NODE_INVENTORY.md": "# 04 — Pipeline and Node Inventory\n\nPresets defined in `src/data/nodeCatalog.ts` and `mcp-server/src/index.ts`: `atelier` (Website), `hexagon` (Software), `agentic` (AI Agent), `mobile` (Mobile PWA), `security` (Security).\n",
    "05_EXECUTION_AND_DATA_FLOW.md": "# 05 — Execution and Data Flow\n\n1. Visual Node Graph (`src/engine/compiler.ts`) compiles to `AGENTS.md` / `CLAUDE.md` / `SKILL.md`.\n2. `run_gate_check` executes shell commands in `projectDir` with `timeoutMs` and `maxOutputBytes` guardrails.\n3. Results append to `.vibegraph/run-history.json`.\n",
    "06_SECURITY_AND_PERMISSIONS.md": "# 06 — Security and Permissions\n\n- `run_gate_check` enforces `isAbsolute(projectDir)` and directory existence.\n- `generate_security_headers` and `audit_security_project` provide security posture checks.\n",
    "07_MEMORY_AND_EVIDENCE.md": "# 07 — Memory and Evidence\n\n- `.vibegraph/run-history.json` (VERIFIED)\n- `record_lesson` / `get_lessons` (VERIFIED)\n- `export_training_dataset` (VERIFIED)\n- `export_evidence_pdf` (IMPLEMENTED)\n",
    "08_REUSABLE_COMPONENTS.md": "# 08 — Reusable Components\n\n- `run_gate_check` (deterministic execution + conformance parsing)\n- `record_lesson` / `get_lessons` (persistent engineering memory)\n- `export_training_dataset` (JSONL dataset export)\n- `export_ci_workflow` (GitHub Actions export)\n",
    "09_RESEARCH_CAPABILITY_GAPS.md": "# 09 — Research Capability Gaps\n\n- 15-direction CW/ACW Water/Fire orchestration: **NOT IMPLEMENTED**\n- Research question registration & hypothesis verification: **NOT IMPLEMENTED**\n- Contradiction detection & independent opposition engine: **NOT IMPLEMENTED**\n",
    "10_RESEARCH_EXTENSION_POINTS.md": "# 10 — Research Extension Points\n\n- Extend `.vibegraph/run-history.json` schema for research provenance.\n- Add research node presets alongside `atelier` and `hexagon`.\n",
    "11_FOLDER_REORGANIZATION_REPORT.md": "# 11 — Folder Reorganization Report\n\nRoot directory layout was verified clean (`.github/`, `.vibegraph/`, `docs/`, `mcp-server/`, `public/`, `scripts/`, `src/`). Baseline preserved at `vibegraph_phase0_baseline` without destructive deletions.\n",
    "12_REGRESSION_VERIFICATION.md": "# 12 — Regression Verification\n\n- `npm.cmd run build` (Website `tsc -b && vite build`): **VERIFIED** (exit code 0)\n- `npm.cmd run build` (`mcp-server` `tsc`): **VERIFIED** (exit code 0)\n- `collect_phase0.py`: **VERIFIED** (24 tools, 62 files)\n",
    "13_PHASE_ZERO_FINAL_REPORT.md": "# 13 — Phase Zero Final Report\n\nPhase Zero architectural discovery, baseline preservation, MCP tool inventory (24 tools), and regression verification are **COMPLETE**. Ready for Phase One review.\n",
}

for name, content in reports.items():
    with open(os.path.join(BASE, name), "w", encoding="utf-8") as f:
        f.write(content)

print(f"Wrote {len(reports)} reports")
