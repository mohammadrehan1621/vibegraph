import { Check, Copy, Shield, Terminal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pickRandomBgVideo } from '../utils/bgVideo';

const MCP_JSON = `{
  "mcpServers": {
    "vibegraph": {
      "command": "npx",
      "args": ["-y", "vibegraph-mcp@0.3.3"]
    }
  }
}`;

const IDE_PATHS: Record<'Antigravity' | 'Cursor' | 'Claude Code', string> = {
  Antigravity: '~/.gemini/antigravity/mcp_config.json',
  Cursor: '~/.cursor/mcp.json',
  'Claude Code': '~/.claude/claude_desktop_config.json',
};

const CANONICAL_MCP_TOOLS: { name: string; desc: string }[] = [
  { name: 'list_presets', desc: 'List available VibeGraph CW+ACW engineering pipelines (hexagon for software, atelier for websites).' },
  { name: 'get_pipeline', desc: 'Get the full ordered CW Execution + ACW Highstakes Checkpoint pipeline for a preset.' },
  { name: 'verify_checkpoint', desc: 'Evaluate an ACW Highstakes Checkpoint gate before advancing to the next CW Execution node.' },
  { name: 'run_gate_check', desc: 'Execute a real build/test/lint command in projectDir for an ACW checkpoint, record timing & pass/fail to .vibegraph/run-history.json, and return the real result.' },
  { name: 'export_ci_workflow', desc: 'Export a ready-to-run .github/workflows/vibegraph-gate.yml CI workflow for the target project.' },
  { name: 'export_evidence_pdf', desc: 'Generate a print-ready .vibegraph/evidence-report.pdf summarizing all recorded gate checks, git commits, timings, and SHA-256 artifact hashes.' },
  { name: 'register_task_contract', desc: 'Register a persistent, hash-verified task contract with mandatory requirements and CW/ACW gate dependencies.' },
  { name: 'get_task_state', desc: 'Return the live persistent state of all gates in a task contract, including STALE/FAIL drift detection.' },
  { name: 'get_next_authorized_action', desc: 'Determine the next authorized gate whose dependencies have passed, or BLOCKED if a dependency failed.' },
  { name: 'validate_task_completion', desc: 'Deterministically validate whether a task contract is VERIFIED_COMPLETE, INCOMPLETE, or FAILED.' },
  { name: 'get_benchmarks', desc: 'Read real recorded gate execution benchmarks from .vibegraph/run-history.json in projectDir.' },
  { name: 'inspect_project', desc: 'Inspect a real project directory on disk: detect stack, check for AGENTS.md, .cursorrules, tsconfig/Cargo.toml, SEO files, and report exact missing items.' },
  { name: 'scaffold_project', desc: 'Write VibeGraph pipeline files (AGENTS.md, .cursorrules, and for websites: robots.txt + sitemap.xml) into projectDir.' },
  { name: 'audit_software_project', desc: 'Deep software audit: scans source files for hardcoded secrets, Rust unwrap() panics, TODO/FIXME markers, and missing .gitignore or CI workflow.' },
  { name: 'generate_software_guardrails', desc: 'Write production .gitignore and .github/workflows/ci.yml (Rust or Node/TS) into a software project.' },
  { name: 'audit_agentic_project', desc: 'Deep AI Agent / RAG audit: scans source files for hardcoded LLM API keys, unsafe unguarded JSON.parse, and missing evals/ or prompts/ directories.' },
  { name: 'scaffold_mobile_pwa', desc: 'Write PWA files (public/manifest.webmanifest and public/sw.js) into projectDir and check index.html for viewport & manifest links.' },
  { name: 'record_lesson', desc: 'Save a verified Error -> Fix lesson into .vibegraph/lessons.json so future runs do not repeat the same mistake.' },
  { name: 'get_lessons', desc: 'Read all recorded Error -> Fix lessons from .vibegraph/lessons.json in projectDir.' },
  { name: 'create_sandbox_worktree', desc: 'Create an isolated git worktree under .vibegraph/worktrees/<branch> so agents can build/test without touching main.' },
  { name: 'run_pipeline_loop', desc: 'Run an ordered list of build/lint/test commands in projectDir, stop on first failure with exact diagnostics, and log all results.' },
  { name: 'audit_security_project', desc: 'Scan source files for exposed secrets, unsafe sinks (eval/dangerouslySetInnerHTML), and missing public/_headers.' },
  { name: 'generate_seo_geo', desc: 'Generate production public/robots.txt, public/sitemap.xml, and public/llms.txt.' },
  { name: 'generate_security_headers', desc: 'Write production Cloudflare Pages / Netlify public/_headers with CSP, HSTS, X-Frame-Options, and Referrer-Policy.' },
  { name: 'check_routes_and_links', desc: 'Scan <Link to="..."> and href="/..." in src/ against defined <Route path="..."> routes to catch broken internal links.' },
  { name: 'export_training_dataset', desc: 'Convert .vibegraph/run-history.json and .vibegraph/lessons.json into SFT/DPO JSONL training data.' },
  { name: 'audit_accessibility', desc: 'Scan .tsx/.jsx/.html files for <img> missing alt attributes and <button> missing type or accessible text.' },
  { name: 'audit_chapter_structure', desc: 'Verify rql-press chapters in src/data/books.ts follow the Chapter I schema (number, title, non-empty paragraphs) with zero drift.' },
];

const GOVERNANCE_MCP_TOOLS: { name: string; desc: string }[] = [
  { name: 'vg_gov_status', desc: '[READ_ONLY] Inspect current authoritative governance state.' },
  { name: 'vg_gov_init', desc: '[STATE_CHANGING] Initialize project and discovery session.' },
  { name: 'vg_gov_define_req', desc: '[STATE_CHANGING] Define structured requirement.' },
  { name: 'vg_gov_confirm', desc: '[STATE_CHANGING] Confirm discovery node.' },
  { name: 'vg_gov_compile_bind', desc: '[STATE_CHANGING] Compile deterministic contract and bind offline pipeline.' },
  { name: 'vg_gov_authorize', desc: '[STATE_CHANGING] Record cooperative authorization.' },
  { name: 'vg_gov_define_conditions', desc: '[STATE_CHANGING] Define mandatory acceptance conditions.' },
  { name: 'vg_gov_run_acceptance', desc: '[STATE_CHANGING] Execute bounded local acceptance script.' },
  { name: 'vg_gov_revise', desc: '[STATE_CHANGING] Revise requirement and invalidate prior authorization.' },
  { name: 'vg_gov_complete', desc: '[STATE_CHANGING] Evaluate completion gate.' },
  { name: 'vg_gov_export', desc: '[READ_ONLY] Export portable integrated record.' },
  { name: 'vg_gov_restore', desc: '[STATE_CHANGING] Restore portable integrated record.' },
  { name: 'vg_gov_evidence_status', desc: '[READ_ONLY] Inspect Stage 3.3 evidence status and latest package metadata.' },
  { name: 'vg_gov_package_evidence', desc: '[STATE_CHANGING] Collect, manifest, package, and verify Stage 3.3 evidence ZIP.' },
  { name: 'vg_gov_semantic_status', desc: '[READ_ONLY] Inspect Stage 4.1 semantic correspondence status.' },
  { name: 'vg_gov_record_correspondence', desc: '[STATE_CHANGING] Record Stage 4.1 semantic correspondence with review metadata.' },
  { name: 'vg_gov_coverage_status', desc: '[READ_ONLY] Inspect Stage 4.2 verification coverage status.' },
  { name: 'vg_gov_define_obligations', desc: '[STATE_CHANGING] Define Stage 4.2 mandatory verification obligations.' },
  { name: 'vg_gov_auth_status', desc: '[READ_ONLY] Inspect Stage 4.3 authenticated-state status.' },
  { name: 'vg_gov_export_authenticated', desc: '[STATE_CHANGING] Export MAC-authenticated governance state envelope.' },
  { name: 'vg_gov_restore_authenticated', desc: '[STATE_CHANGING] Verify and restore a MAC-authenticated governance state envelope.' },
  { name: 'vg_gov_recovery_status', desc: '[READ_ONLY] Inspect Stage 4.4 trusted-recovery status.' },
  { name: 'vg_gov_commit_checkpoint', desc: '[STATE_CHANGING] Commit a monotonic trusted checkpoint and continuity anchor.' },
  { name: 'vg_gov_recover_checkpoint', desc: '[STATE_CHANGING] Recover authoritative state from the committed trusted checkpoint.' },
  { name: 'vg_gov_independent_auth_status', desc: '[READ_ONLY] Inspect Stage 4.5 independent authority status.' },
  { name: 'vg_gov_request_auth_challenge', desc: '[STATE_CHANGING] Issue a single-use authorization challenge for external operator signing.' },
  { name: 'vg_gov_submit_auth_receipt', desc: '[STATE_CHANGING] Submit an externally signed Ed25519 authorization receipt.' },
  { name: 'vg_gov_revoke_auth', desc: '[STATE_CHANGING] Revoke an accepted independent authorization receipt by receiptId.' },
  { name: 'vg_gov_recursive_status', desc: '[READ_ONLY] Inspect Stage 4.6 prospective recursive governance status and promotion eligibility.' },
  { name: 'vg_gov_register_recursive_task', desc: '[STATE_CHANGING] Register a non-website SELF_EVOLUTION_ENGINEERING recursive task with strict governing/candidate isolation.' },
  { name: 'vg_gov_record_recursive_verification', desc: '[STATE_CHANGING] Record governing-reference verification results for a registered recursive task.' },
];

interface DocsPageProps {
  onOpenLegal: (tab: 'license' | 'privacy' | 'terms') => void;
}

export function DocsPage({ onOpenLegal }: DocsPageProps) {
  const [copied, setCopied] = useState(false);
  const [ide, setIde] = useState<'Antigravity' | 'Cursor' | 'Claude Code'>('Antigravity');
  const bgVideo = useMemo(() => pickRandomBgVideo(), []);

  const copyConfig = async () => {
    await navigator.clipboard.writeText(MCP_JSON);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const totalTools = CANONICAL_MCP_TOOLS.length + GOVERNANCE_MCP_TOOLS.length; // 59 tools (28 baseline + 31 governance)

  return (
    <div className="relative w-full text-zinc-100">
      <video
        autoPlay
        loop
        muted
        playsInline
        src={bgVideo}
        className="pointer-events-none fixed inset-0 h-full w-full object-cover"
      />
      <div className="pointer-events-none fixed inset-0 bg-[#0a0a0f]/35" />
      <div className="relative z-10 mx-auto max-w-4xl px-6 py-12 space-y-10">
        <div>
          <p className="font-mono text-xs tracking-wider text-violet-300 uppercase">
            vibegraph-mcp@0.3.3 · Plugin 1.2.0 · Web 0.2.0
          </p>
          <h1 className="mt-1 text-3xl font-bold text-white">Docs &amp; MCP Server</h1>
          <p className="mt-2 text-sm text-zinc-300">
            Connect <code className="text-zinc-100">vibegraph-mcp@0.3.3</code> to Antigravity, Cursor, or
            Claude Code to expose {totalTools} MCP tools ({CANONICAL_MCP_TOOLS.length} canonical CW/ACW baseline + {GOVERNANCE_MCP_TOOLS.length} Phase 4 governance tools).
          </p>
        </div>

        {/* MCP Config */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Terminal className="h-4 w-4 text-violet-400" />
              1. Add Portable Config to your MCP Client
            </div>
            <button
              type="button"
              onClick={copyConfig}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0a0a0f]/25 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(['Antigravity', 'Cursor', 'Claude Code'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setIde(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    ide === tab
                      ? 'bg-violet-600 text-white'
                      : 'border border-white/10 bg-[#0a0a0f]/25 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <code className="text-[11px] text-zinc-400">{IDE_PATHS[ide]}</code>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-[#0a0a0f]/45 p-4 font-mono text-xs text-zinc-200">
            {MCP_JSON}
          </pre>
          <p className="mt-3 text-xs text-zinc-300">
            Optional global installation:{' '}
            <code className="rounded bg-black/40 px-1.5 py-0.5 text-zinc-100">
              npm install -g vibegraph-mcp@0.3.3
            </code>{' '}
            (then invoke <code className="text-zinc-100">vibegraph-mcp</code> directly).
          </p>
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-400">
            By copying or running <code className="text-zinc-200">vibegraph-mcp</code>, you agree to the{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('license')}
              className="font-semibold text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              AGPL-3.0-or-later / Commercial License
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="font-semibold text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              Terms &amp; Conditions
            </button>{' '}
            (local stdio execution; <code className="text-zinc-200">OBSERVATION</code> mode default; Phase 4 governance{' '}
            <code className="text-zinc-200">ACCEPTED_BOUNDED</code> — does not establish OS isolation, proof of human participation, or universal correctness).
          </p>
        </section>

        {/* Baseline Tools */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <h2 className="text-sm font-semibold text-white">
            2. Canonical Baseline CW/ACW Tools ({CANONICAL_MCP_TOOLS.length})
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Pipeline definitions, task contracts, gate checks, audits, scaffolding, and evidence export in{' '}
            <code className="text-zinc-200">vibegraph-mcp@0.3.3</code>.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {CANONICAL_MCP_TOOLS.map((t) => (
              <div key={t.name} className="rounded-xl border border-white/10 bg-[#0a0a0f]/35 p-3.5">
                <code className="text-xs font-semibold text-violet-300">{t.name}</code>
                <p className="mt-1 text-xs text-zinc-300">{t.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Phase 4 Governance Tools */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <h2 className="text-sm font-semibold text-white">
            3. Phase 4 Governance Tools ({GOVERNANCE_MCP_TOOLS.length})
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Authoritative governance tools (<code className="text-zinc-200">vg_gov_*</code>) covering Stages 4.1–4.7 within their accepted bounded operating scope.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {GOVERNANCE_MCP_TOOLS.map((t) => (
              <div key={t.name} className="rounded-xl border border-white/10 bg-[#0a0a0f]/35 p-3.5">
                <code className="text-xs font-semibold text-emerald-300">{t.name}</code>
                <p className="mt-1 text-xs text-zinc-300">{t.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* License */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield className="h-4 w-4 text-emerald-400" />
            License: AGPL-3.0-or-later + Commercial Dual-License
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-300">
            Free for personal, research, educational, and open-source use under GNU AGPL v3.0 or later.
            A separate Commercial License is required to embed or distribute VibeGraph inside a
            closed-source proprietary product.
          </p>
        </section>
      </div>
    </div>
  );
}
