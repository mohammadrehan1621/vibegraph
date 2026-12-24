# VibeGraph — Visual Node Engine & Skill Compiler

**The Blueprint Before the Prompt.**  
VibeGraph is an open-source visual architecture studio and **Model Context Protocol (`vibegraph-mcp`)** server that structures AI coding workflows around explicit contracts, checkpoints, and build/test verification.

Instead of relying solely on one-off prompts, you wire your project visually using **CW (Execution) + ACW (Highstakes Checkpoint)** nodes, compile rulebooks (`AGENTS.md`, `.cursorrules`, `CLAUDE.md`, `SKILL.md`), and connect **59 MCP tools** (`28` canonical CW/ACW baseline + `31` Phase 4 `vg_gov_*` governance tools).

- **NPM Package:** `vibegraph-mcp@0.3.3`
- **Antigravity Plugin candidate:** `1.2.1` (28 skills, 8 subagents, 1 rule, 6 lifecycle hooks)
- **Web App / Intent Studio:** `0.2.0`

---

## Generation I — Corrective Maintenance Release

Published on 24 December 2026, `vibegraph-mcp@0.3.3` supersedes v0.3.2 as the maintained public runtime of VibeGraph Generation I. Foundational development remains concluded within documented qualifications.

This release corrects missing governance runtime dependencies and working-directory-dependent module resolution affecting earlier distributions. Users of v0.3.1 and v0.3.2 should upgrade. The corresponding portable plugin candidate is v1.2.1.

- Public runtime: 59 MCP tools (28 baseline and 31 governance).
- Windows candidate qualification recorded 42 positive, 14 fail-closed-only and 3 input-validation-only tool results; 12/12 historical regression suites and 27/27 runtime parity checks passed locally.
- Linux publication workflow #15 completed successfully; macOS remains untested.
- Publication: npm trusted publishing through GitHub Actions, with founder approval.
- Release source: [commit 9b1741c](https://github.com/mohammadrehan1621/vibegraph/commit/9b1741cd174263c7a9a64ff3e3e0833c2da372ff).
- [npm package](https://www.npmjs.com/package/vibegraph-mcp/v/0.3.3) · [Publication workflow](https://github.com/mohammadrehan1621/vibegraph/actions/workflows/publish-mcp.yml) · [Official website](https://vibegraph.rehanquantlab.com).

Qualification is bounded; independent runtime reproduction and unrestricted security are not established. This release does not expand foundational capabilities.

---

## How It Works

```mermaid
flowchart LR
    A["Visual Node Studio (React Flow)"] --> B["Skill Compiler"]
    B --> C["AGENTS.md / .cursorrules / CLAUDE.md / SKILL.md (.zip)"]
    A --> D["vibegraph-mcp@0.3.3 (Stdio JSON-RPC · 59 Tools)"]
    D --> E["Disk Audits & Scaffolding (28 Baseline Tools)"]
    D --> F["Phase 4 Governance Service (31 vg_gov_* Tools)"]
```

1. **Wire**: Pick one of 5 built-in pipelines (78 total nodes) or compose your own in **Custom Studio**.
2. **Compile**: Export a `.zip` bundle containing `AGENTS.md`, `.cursorrules`, `CLAUDE.md`, `SKILL.md`, and `mcp_config.json`.
3. **Verify**: Connect `vibegraph-mcp@0.3.3` to **Antigravity**, **Cursor**, or **Claude Code** to run disk audits, build/test gates, task contracts, and bounded Phase 4 governance operations.

---

## Deep Dive: 5 Built-In Pipelines (78 Nodes)

### 1. Website Pipeline — RQL Atelier (26 Nodes)
13 CW Execution nodes paired with 13 ACW Highstakes Checkpoints:
- **Strategy & Brand**: Purpose, positioning, visual design system, typography, and motion tokens.
- **Engineering & SEO/GEO**: Frontend/backend boundaries, `robots.txt`, `sitemap.xml`, `llms.txt`, JSON-LD Schema, and Core Web Vitals.
- **MCP Tools**: `inspect_project`, `scaffold_project`, `generate_seo_geo`, `check_routes_and_links`, `audit_accessibility`.

### 2. Software Pipeline — Hexagon Engine (16 Nodes)
8 CW Execution nodes paired with 8 ACW Highstakes Checkpoints:
- **Architecture**: Domain & Spec → Core Architecture → State & Persistence → UI / CLI Surface → Security & Auth → Tests & Benchmarks → Packaging & Release.
- **MCP Tools**: `audit_software_project`, `generate_software_guardrails`.

### 3. AI Agent / RAG Pipeline (12 Nodes)
6 CW Execution nodes paired with 6 ACW Highstakes Checkpoints:
- **Reliability**: Agent Goal & Tools → Prompt & Zod Schema Contracts → Memory & Retrieval (RAG) → Tool-Call Sandboxing → Evals & Benchmarks → Guardrails & Deployment.
- **MCP Tool (`audit_agentic_project`)**: Scans source files for hardcoded LLM API keys, unsafe unguarded `JSON.parse`, and missing `evals/` or `prompts/` directories.

### 4. Mobile / PWA Pipeline (12 Nodes)
6 CW Execution nodes paired with 6 ACW Highstakes Checkpoints:
- **Installability**: App Shell & Navigation → Offline & Local Storage → Responsive Touch UI → Auth & Notifications → Manifest, Icons & PWA → Device QA & Release.
- **MCP Tool (`scaffold_mobile_pwa`)**: Writes `public/manifest.webmanifest` and `public/sw.js` to disk and checks `index.html` for viewport & manifest links.

### 5. Security & DPDP Gate (12 Nodes)
6 CW Execution nodes paired with 6 ACW Highstakes Checkpoints:
- **Compliance**: Threat Model & Auth → Secrets & Env Hygiene → Input Validation & Injection → Headers, CORS & CSP → Privacy & DPDP / GDPR Consent → Security QA & Release.
- **MCP Tools**: `audit_security_project`, `generate_security_headers`.

### 6. Custom Studio
Compose any combination of nodes from `src/data/nodeCatalog.ts` or add custom nodes on the fly.

---

## `vibegraph-mcp@0.3.3` Setup

Install globally or run directly with `npx`:

```bash
npm install -g vibegraph-mcp@0.3.3
```

Add `vibegraph` to your AI coding client (`~/.gemini/antigravity/mcp_config.json`, `~/.cursor/mcp.json`, or `~/.claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "vibegraph": {
      "command": "npx",
      "args": ["-y", "vibegraph-mcp@0.3.3"]
    }
  }
}
```

---

## Complete MCP Tool Inventory (59 Tools)

### Baseline CW/ACW Pipeline & Engineering Tools (28 Tools)

| Tool | Purpose |
| :--- | :--- |
| `list_presets` | List available VibeGraph CW+ACW engineering pipelines (`hexagon` for software, `atelier` for websites). |
| `get_pipeline` | Get the full ordered CW Execution + ACW Highstakes Checkpoint pipeline for a preset. |
| `verify_checkpoint` | Evaluate an ACW Highstakes Checkpoint gate before advancing to the next CW Execution node. |
| `run_gate_check` | Execute a real build/test/lint command in `projectDir` for an ACW checkpoint, record timing & pass/fail to `.vibegraph/run-history.json`, and return the real result. |
| `export_ci_workflow` | Export a ready-to-run `.github/workflows/vibegraph-gate.yml` CI workflow for the target project. |
| `export_evidence_pdf` | Generate a print-ready `.vibegraph/evidence-report.pdf` summarizing all recorded gate checks, git commits, timings, and SHA-256 artifact hashes. |
| `register_task_contract` | Register a persistent, hash-verified task contract with mandatory requirements and CW/ACW gate dependencies. |
| `get_task_state` | Return the live persistent state of all gates in a task contract, including `STALE`/`FAIL` drift detection. |
| `get_next_authorized_action` | Determine the next authorized gate whose dependencies have passed, or `BLOCKED` if a dependency failed. |
| `validate_task_completion` | Deterministically validate whether a task contract is `VERIFIED_COMPLETE`, `INCOMPLETE`, or `FAILED`. |
| `get_benchmarks` | Read real recorded gate execution benchmarks from `.vibegraph/run-history.json` in `projectDir`. |
| `inspect_project` | Inspect a real project directory on disk: detect stack, check for `AGENTS.md`, `.cursorrules`, `tsconfig`/`Cargo.toml`, SEO files, and report exact missing items. |
| `scaffold_project` | Write VibeGraph pipeline files (`AGENTS.md`, `.cursorrules`, and for websites: `robots.txt` + `sitemap.xml`) into `projectDir`. |
| `audit_software_project` | Deep software audit: scans source files for hardcoded secrets, Rust `unwrap()` panics, `TODO`/`FIXME` markers, and missing `.gitignore` or CI workflow. |
| `generate_software_guardrails` | Write production `.gitignore` and `.github/workflows/ci.yml` (Rust or Node/TS) into a software project. |
| `audit_agentic_project` | Deep AI Agent / RAG audit: scans source files for hardcoded LLM API keys, unsafe unguarded `JSON.parse`, and missing `evals/` or `prompts/` directories. |
| `scaffold_mobile_pwa` | Write PWA files (`public/manifest.webmanifest` and `public/sw.js`) into `projectDir` and check `index.html` for viewport & manifest links. |
| `record_lesson` | Save a verified Error -> Fix lesson into `.vibegraph/lessons.json` so future runs do not repeat the same mistake. |
| `get_lessons` | Read all recorded Error -> Fix lessons from `.vibegraph/lessons.json` in `projectDir`. |
| `create_sandbox_worktree` | Create an isolated git worktree under `.vibegraph/worktrees/<branch>` so agents can build/test without touching `main`. |
| `run_pipeline_loop` | Run an ordered list of build/lint/test commands in `projectDir`, stop on first failure with exact diagnostics, and log all results. |
| `audit_security_project` | Scan source files for exposed secrets, unsafe sinks (`eval`/`dangerouslySetInnerHTML`), and missing `public/_headers`. |
| `generate_seo_geo` | Generate production `public/robots.txt`, `public/sitemap.xml`, and `public/llms.txt`. |
| `generate_security_headers` | Write production Cloudflare Pages / Netlify `public/_headers` with CSP, HSTS, `X-Frame-Options`, and `Referrer-Policy`. |
| `check_routes_and_links` | Scan `<Link to="...">` and `href="/..."` in `src/` against defined `<Route path="...">` routes to catch broken internal links. |
| `export_training_dataset` | Convert `.vibegraph/run-history.json` and `.vibegraph/lessons.json` into SFT/DPO JSONL training data. |
| `audit_accessibility` | Scan `.tsx`/`.jsx`/`.html` files for `<img>` missing `alt` attributes and `<button>` missing `type` or accessible text. |
| `audit_chapter_structure` | Verify `rql-press` chapters in `src/data/books.ts` follow the Chapter I schema (number, title, non-empty paragraphs) with zero drift. |

### Phase 4 Authoritative Governance Tools (31 `vg_gov_*` Tools)

| Tool | Mode | Purpose |
| :--- | :--- | :--- |
| `vg_gov_status` | `READ_ONLY` | Inspect current authoritative governance state. |
| `vg_gov_init` | `STATE_CHANGING` | Initialize project and discovery session. |
| `vg_gov_define_req` | `STATE_CHANGING` | Define structured requirement. |
| `vg_gov_confirm` | `STATE_CHANGING` | Confirm discovery node. |
| `vg_gov_compile_bind` | `STATE_CHANGING` | Compile deterministic contract and bind offline pipeline. |
| `vg_gov_authorize` | `STATE_CHANGING` | Record cooperative authorization. |
| `vg_gov_define_conditions` | `STATE_CHANGING` | Define mandatory acceptance conditions. |
| `vg_gov_run_acceptance` | `STATE_CHANGING` | Execute bounded local acceptance script. |
| `vg_gov_revise` | `STATE_CHANGING` | Revise requirement and invalidate prior authorization. |
| `vg_gov_complete` | `STATE_CHANGING` | Evaluate completion gate. |
| `vg_gov_export` | `READ_ONLY` | Export portable integrated record. |
| `vg_gov_restore` | `STATE_CHANGING` | Restore portable integrated record. |
| `vg_gov_evidence_status` | `READ_ONLY` | Inspect Stage 3.3 evidence status and latest package metadata. |
| `vg_gov_package_evidence` | `STATE_CHANGING` | Collect, manifest, package, and verify Stage 3.3 evidence ZIP. |
| `vg_gov_semantic_status` | `READ_ONLY` | Inspect Stage 4.1 semantic correspondence status. |
| `vg_gov_record_correspondence` | `STATE_CHANGING` | Record Stage 4.1 semantic correspondence with review metadata. |
| `vg_gov_coverage_status` | `READ_ONLY` | Inspect Stage 4.2 verification coverage status. |
| `vg_gov_define_obligations` | `STATE_CHANGING` | Define Stage 4.2 mandatory verification obligations. |
| `vg_gov_auth_status` | `READ_ONLY` | Inspect Stage 4.3 authenticated-state status. |
| `vg_gov_export_authenticated` | `STATE_CHANGING` | Export MAC-authenticated governance state envelope. |
| `vg_gov_restore_authenticated` | `STATE_CHANGING` | Verify and restore a MAC-authenticated governance state envelope. |
| `vg_gov_recovery_status` | `READ_ONLY` | Inspect Stage 4.4 trusted-recovery status. |
| `vg_gov_commit_checkpoint` | `STATE_CHANGING` | Commit a monotonic trusted checkpoint and continuity anchor. |
| `vg_gov_recover_checkpoint` | `STATE_CHANGING` | Recover authoritative state from the committed trusted checkpoint. |
| `vg_gov_independent_auth_status` | `READ_ONLY` | Inspect Stage 4.5 independent authority status. |
| `vg_gov_request_auth_challenge` | `STATE_CHANGING` | Issue a single-use authorization challenge for external operator signing. |
| `vg_gov_submit_auth_receipt` | `STATE_CHANGING` | Submit an externally signed Ed25519 authorization receipt. |
| `vg_gov_revoke_auth` | `STATE_CHANGING` | Revoke an accepted independent authorization receipt by `receiptId`. |
| `vg_gov_recursive_status` | `READ_ONLY` | Inspect Stage 4.6 prospective recursive governance status and promotion eligibility. |
| `vg_gov_register_recursive_task` | `STATE_CHANGING` | Register a non-website `SELF_EVOLUTION_ENGINEERING` recursive task with strict governing/candidate isolation. |
| `vg_gov_record_recursive_verification` | `STATE_CHANGING` | Record governing-reference verification results for a registered recursive task. |

---

## Accepted Phase 4 Bounded Capabilities & Limitations

Phase 4 governance capabilities (Stages 4.1–4.7: Semantic Governance Integrity, Verification Coverage, Authenticated State, Trusted Recovery, Independent Authority, Prospective Recursive Governance, and Integrated Architectural Qualification) are **`ACCEPTED_BOUNDED`** within the connected HTTP/MCP operating mode.

**Explicit Residual Limitations:**
- Native lifecycle hooks default to `OBSERVATION` mode.
- Does **not** establish OS-enforced isolation, genuine human participation proof beyond cryptographic signature verification, full machine power-loss restart durability, universal semantic correctness, autonomous self-modification, scientific superiority, or unrestricted security.
- `export_evidence_pdf` requires Python 3 with `reportlab` installed on the host.

---

## Quick Start (Web Studio)

```bash
git clone https://github.com/mohammadrehan1621/vibegraph.git
cd vibegraph
npm ci
npm run dev
```

### Production Build & Cloudflare Workers Deploy

```bash
npm run build
npx wrangler deploy
```

---

## License

Open Source under **AGPL-3.0-or-later + Commercial Dual-License** (see [LICENSE](LICENSE)).
