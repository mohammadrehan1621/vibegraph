# VibeGraph MCP (`vibegraph-mcp`)

**The Blueprint Before the Prompt.**  
Official Website: https://vibegraph.rehanquantlab.com  
Repository: https://github.com/mohammadrehan1621/vibegraph

`vibegraph-mcp` is the Model Context Protocol (MCP) server for **VibeGraph**. It exposes **28 MCP tools** for CW (Execution) + ACW (Checkpoint) pipeline definitions, task contracts, gate checks, project audits, and evidence reporting.

---

## Portable Installation (npm)

Install globally or run directly with `npx`:

```bash
npm install -g vibegraph-mcp@0.2.1
```

Add `vibegraph` to your AI coding client (`~/.gemini/antigravity/mcp_config.json`, `~/.cursor/mcp.json`, or `~/.claude/claude_desktop_config.json`) using a version-pinned `npx` configuration:

```json
{
  "mcpServers": {
    "vibegraph": {
      "command": "npx",
      "args": ["-y", "vibegraph-mcp@0.2.1"]
    }
  }
}
```

---

## Complete MCP Tool Inventory (28 Tools)

| Tool | Purpose |
| :--- | :--- |
| `list_presets` | Lists built-in CW/ACW pipeline presets and node counts. |
| `get_pipeline` | Returns ordered CW Execution and ACW Checkpoint steps for a preset. |
| `verify_checkpoint` | Verifies checkpoint completion and records evidence state. |
| `run_gate_check` | Executes configured build/test/lint gate commands and records receipts. |
| `export_ci_workflow` | Generates a GitHub Actions CI workflow for pipeline gates. |
| `export_evidence_pdf` | Generates an evidence summary PDF (requires Python reporting helper). |
| `register_task_contract` | Registers a persistent task contract with required gates and artifacts. |
| `get_task_state` | Retrieves current contract, gate, and verification status for a task. |
| `get_next_authorized_action` | Returns the next authorized CW/ACW step based on recorded gate state. |
| `validate_task_completion` | Evaluates whether all mandatory gates and source-state receipts are valid. |
| `get_benchmarks` | Reads recorded gate execution benchmarks from `.vibegraph/run-history.json`. |
| `inspect_project` | Inspects web projects for SEO, metadata, and directory structure. |
| `scaffold_project` | Scaffolds starter project configs and guardrails to disk. |
| `audit_software_project` | Scans source files for common secret patterns, panics, and missing guardrails. |
| `generate_software_guardrails` | Generates software guardrail configuration files for a project. |
| `audit_agentic_project` | Scans for hardcoded LLM keys, unguarded `JSON.parse()`, and missing `evals/`. |
| `scaffold_mobile_pwa` | Writes `public/manifest.webmanifest` and `public/sw.js` and checks `index.html`. |
| `record_lesson` | Records an engineering lesson into persistent project storage. |
| `get_lessons` | Retrieves recorded engineering lessons for a project. |
| `create_sandbox_worktree` | Creates an isolated Git worktree for sandboxed execution. |
| `run_pipeline_loop` | Runs an iterative pipeline gate loop and records results. |
| `audit_security_project` | Audits project configuration and code for common security posture issues. |
| `generate_seo_geo` | Generates SEO and GEO artifacts (`robots.txt`, `sitemap.xml`, `llms.txt`). |
| `generate_security_headers` | Generates security header configurations (`CSP`, `HSTS`, etc.). |
| `check_routes_and_links` | Checks declared routes and links within a web project. |
| `export_training_dataset` | Exports recorded pipeline run history as a structured dataset. |
| `audit_accessibility` | Audits frontend source files for common accessibility issues. |
| `audit_chapter_structure` | Audits structured document/chapter layouts against expected sections. |

---

## Capabilities & Limitations

- **Default Mode (`OBSERVATION`):** Native lifecycle hooks default to `OBSERVATION` mode (recording events and evaluating decisions without globally blocking ordinary host operations).
- **Deferred Governance (`ADVANCED_GOVERNANCE_DEFERRED`):** Advanced multi-tenant/remote signing governance is deferred; local receipt verification operates within the same OS user trust boundary (Level A).
- **Evidence Scope:** Gate checks and audits report actual command exit codes, file checks, and Git working-tree digests; they do not guarantee absolute security, correctness, or prevention of all AI coding errors.
- **PDF Reporting Prerequisite:** `export_evidence_pdf` invokes `reporting/vibegraph_pdf.py` and requires Python 3 with `reportlab` installed on the host.

---

## Source Development

To build and test from source:

```bash
git clone https://github.com/mohammadrehan1621/vibegraph.git
cd vibegraph/mcp-server
npm install
npm run build
```

To run the web studio locally:

```bash
cd vibegraph
npm install
npm run dev
```

### Cloudflare Workers Deployment (Web Studio)

The official VibeGraph website (`https://vibegraph.rehanquantlab.com`) is deployed on **Cloudflare Workers** (via GitHub–Cloudflare Workers integration or Wrangler):

```bash
npm run build
npx wrangler deploy
```

---

## License

Open Source under **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`) + Commercial Dual-License** (see [LICENSE](LICENSE)).
