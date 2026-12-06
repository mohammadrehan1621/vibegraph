# VibeGraph — Visual Node Engine & Skill Compiler

**The Blueprint Before the Prompt.**  
Stop AI coding agents from drifting, breaking working code, or generating generic UIs. Wire your architecture visually and compile conflict-free `AGENTS.md`, `.cursorrules`, `CLAUDE.md`, and `SKILL.md` bundles in one click.

---

## 5 Built-In Pipelines (78 Nodes) + Custom Studio

1. **Website Pipeline — RQL Atelier (26 Nodes)**: 13 CW Execution + 13 ACW Highstakes Checkpoints (Strategy, Brand, UX, Design System, Motion, SEO/GEO, Security).
2. **Software Pipeline — Hexagon Engine (16 Nodes)**: 8 CW Execution + 8 ACW Checkpoints (Domain Spec, Core Architecture, State, Security, Tests, Packaging).
3. **AI Agent / RAG Pipeline (12 Nodes)**: 6 CW Execution + 6 ACW Checkpoints (Tool Sandboxing, Zod Schemas, RAG Retrieval, Evals).
4. **Mobile / PWA Pipeline (12 Nodes)**: 6 CW Execution + 6 ACW Checkpoints (Offline Storage, Touch UI, Service Workers, Manifests).
5. **Security & DPDP Gate (12 Nodes)**: 6 CW Execution + 6 ACW Checkpoints (Threat Modeling, Secrets Hygiene, CSP/HSTS Headers, DPDP/GDPR Consent).
6. **Custom Studio**: Build your own node graph from `NODE_CATALOG` and export `.zip` bundles.

---

## `vibegraph-mcp` (Model Context Protocol Server)

Connect `vibegraph-mcp` to **Antigravity**, **Cursor**, or **Claude Code** so AI agents can pull pipelines and run real disk/build gates:

```json
{
  "mcpServers": {
    "vibegraph": {
      "command": "node",
      "args": ["C:/Users/rehan/.gemini/antigravity/scratch/vibegraph/mcp-server/dist/index.js"]
    }
  }
}
```

### Exposed MCP Tools
- `list_presets` / `get_pipeline` — Pull ordered CW Execution + ACW Checkpoint steps.
- `audit_software_project` / `inspect_project` / `audit_agentic_project` — Scan real source files for secrets, unguarded `JSON.parse()`, and missing SEO/viewport tags.
- `scaffold_project` / `generate_software_guardrails` / `scaffold_mobile_pwa` — Write real config, manifest, and service worker files to disk.
- `run_gate_check` / `get_benchmarks` — Execute real build/test commands and log pass rates + duration to `.vibegraph/run-history.json`.

---

## Quick Start

```bash
git clone https://github.com/mohammadrehan1621/vibegraph.git
cd vibegraph
npm install
npm run dev
```

### Build & Deploy (Cloudflare Pages)

```bash
npm run build
npx wrangler pages deploy dist --project-name vibegraph
```

### License
Open Source under **AGPLv3 + Commercial Dual-License** (see [LICENSE](LICENSE)).
