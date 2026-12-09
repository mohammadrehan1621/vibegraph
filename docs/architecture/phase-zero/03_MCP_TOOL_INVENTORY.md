# 03 — MCP Tool Inventory

Total registered tools: **24**.

- `list_presets`: List available VibeGraph CW+ACW engineering pipelines (hexagon for software, atelier for websites).
- `get_pipeline`: Get the full ordered CW Execution + ACW Highstakes Checkpoint pipeline for a preset.
- `verify_checkpoint`: Evaluate an ACW Highstakes Checkpoint gate before advancing to the next CW Execution node.
- `run_gate_check`: Execute a real build/test/lint command in projectDir for an ACW checkpoint, record timing & pass/fail to .vibegraph/run-history.json, and return the real result.
- `export_ci_workflow`: Export a ready-to-run .github/workflows/vibegraph-gate.yml CI workflow for the target project.
- `export_evidence_pdf`: Generate a print-ready .vibegraph/evidence-report.pdf summarizing all recorded gate checks, git commits, timings, and SHA-256 artifact hashes.
- `get_benchmarks`: Read real recorded gate execution benchmarks from .vibegraph/run-history.json in projectDir.
- `inspect_project`: Inspect a real project directory on disk: detect stack, check for AGENTS.md, .cursorrules, tsconfig/Cargo.toml, SEO files, and report exact missing items.
- `scaffold_project`: Actually write real VibeGraph pipeline files (AGENTS.md, .cursorrules, and for websites: robots.txt + sitemap.xml) into projectDir.
- `audit_software_project`: Deep software audit: scans source files for hardcoded secrets, Rust unwrap() panics, TODO/FIXME markers, and missing .gitignore or CI workflow.
- `generate_software_guardrails`: Write production .gitignore and .github/workflows/ci.yml (Rust or Node/TS) into a software project.
- `audit_agentic_project`: Deep AI Agent / RAG audit: scans source files for hardcoded LLM API keys, unsafe unguarded JSON.parse, and missing evals/ or prompts/ directories.
- `scaffold_mobile_pwa`: Write real PWA files (public/manifest.webmanifest and public/sw.js) into projectDir and check index.html for viewport & manifest links.
- `record_lesson`: Save a verified Error -> Fix lesson into .vibegraph/lessons.json so future runs never repeat the same mistake.
- `get_lessons`: Read all recorded Error -> Fix lessons from .vibegraph/lessons.json in projectDir.
- `create_sandbox_worktree`: Create an isolated git worktree under .vibegraph/worktrees/<branch> so agents can build/test without touching main.
- `run_pipeline_loop`: Run an ordered list of build/lint/test commands in projectDir, stop on first failure with exact diagnostics, and log all results.
- `audit_security_project`: Scan source files for exposed secrets, unsafe sinks (eval/dangerouslySetInnerHTML), and missing public/_headers.
- `generate_seo_geo`: Generate production public/robots.txt, public/sitemap.xml, and public/llms.txt.
- `generate_security_headers`: Write production Cloudflare Pages / Netlify public/_headers with CSP, HSTS, X-Frame-Options, and Referrer-Policy.
- `check_routes_and_links`: Scan <Link to=
- `export_training_dataset`: Convert .vibegraph/run-history.json and .vibegraph/lessons.json into SFT/DPO JSONL training data.
- `audit_accessibility`: Scan .tsx/.jsx/.html files for <img> missing alt attributes and <button> missing type or accessible text.
- `audit_chapter_structure`: Verify rql-press chapters in src/data/books.ts follow the Chapter I schema (number, title, non-empty paragraphs) with zero drift.
