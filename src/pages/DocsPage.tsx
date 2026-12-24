import { Check, Copy, Shield, Terminal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pickRandomBgVideo } from '../utils/bgVideo';

const MCP_JSON = `{
  "mcpServers": {
    "vibegraph": {
      "command": "npx",
      "args": ["-y", "vibegraph-mcp@0.3.2"]
    }
  }
}`;

const IDE_PATHS: Record<'Antigravity' | 'Cursor' | 'Claude Code', string> = {
  Antigravity: '~/.gemini/antigravity/mcp_config.json',
  Cursor: '~/.cursor/mcp.json',
  'Claude Code': '~/.claude/claude_desktop_config.json',
};

const CANONICAL_MCP_TOOLS: { name: string; desc: string }[] = [
  { name: 'list_presets', desc: 'Lists built-in CW/ACW pipeline presets and node counts.' },
  { name: 'get_pipeline', desc: 'Returns ordered CW Execution + ACW Checkpoint steps.' },
  { name: 'verify_checkpoint', desc: 'Verifies checkpoint completion and records evidence state.' },
  { name: 'run_gate_check', desc: 'Executes configured build/test/lint gate commands & logs receipts.' },
  { name: 'export_ci_workflow', desc: 'Generates a GitHub Actions CI workflow for pipeline gates.' },
  { name: 'export_evidence_pdf', desc: 'Generates a PDF evidence report (requires Python reporting helper).' },
  { name: 'register_task_contract', desc: 'Registers a persistent task contract with required gates.' },
  { name: 'get_task_state', desc: 'Retrieves contract, gate, and verification status for a task.' },
  { name: 'get_next_authorized_action', desc: 'Returns the next authorized step from recorded gate state.' },
  { name: 'validate_task_completion', desc: 'Checks mandatory gates and source-state receipts.' },
  { name: 'get_benchmarks', desc: 'Reads .vibegraph/run-history.json for pass rate & avg ms.' },
  { name: 'inspect_project', desc: 'Checks web projects for SEO, metadata, and directory structure.' },
  { name: 'scaffold_project', desc: 'Scaffolds starter project configs and guardrails to disk.' },
  { name: 'audit_software_project', desc: 'Scans source files for common secrets, panics, and guardrails.' },
  { name: 'generate_software_guardrails', desc: 'Generates software guardrail config files for a project.' },
  { name: 'audit_agentic_project', desc: 'Scans for hardcoded LLM keys, unguarded JSON.parse(), and evals/.' },
  { name: 'scaffold_mobile_pwa', desc: 'Writes manifest.webmanifest + sw.js and checks index.html.' },
  { name: 'record_lesson', desc: 'Records an engineering lesson into persistent project storage.' },
  { name: 'get_lessons', desc: 'Retrieves recorded engineering lessons for a project.' },
  { name: 'create_sandbox_worktree', desc: 'Creates an isolated Git worktree for sandboxed work.' },
  { name: 'run_pipeline_loop', desc: 'Runs an iterative pipeline gate loop and records results.' },
  { name: 'audit_security_project', desc: 'Audits project config and code for common security posture issues.' },
  { name: 'generate_seo_geo', desc: 'Generates robots.txt, sitemap.xml, and llms.txt artifacts.' },
  { name: 'generate_security_headers', desc: 'Generates CSP, HSTS, and security header configurations.' },
  { name: 'check_routes_and_links', desc: 'Checks declared routes and internal links in a web project.' },
  { name: 'export_training_dataset', desc: 'Exports recorded pipeline run history as a structured dataset.' },
  { name: 'audit_accessibility', desc: 'Audits frontend source files for common accessibility issues.' },
  { name: 'audit_chapter_structure', desc: 'Audits structured document chapters against expected sections.' },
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
            Generation I Final Public Edition · vibegraph-mcp@0.3.2 · Plugin 1.2.0 · Intent Studio 0.2.0
          </p>
          <h1 className="mt-1 text-3xl font-bold text-white">Docs &amp; MCP Server</h1>
          <p className="mt-2 text-sm text-zinc-300">
            Connect <code className="text-zinc-100">vibegraph-mcp@0.3.2</code> to Antigravity, Cursor, or
            Claude Code to expose 59 MCP tools (28 canonical CW/ACW baseline + 31 Phase 4 governance tools).
            Release tag: <code className="text-zinc-100">v0.3.2-published</code> (commit{' '}
            <code className="text-zinc-100">80cc6eb78526f434610c8a4fc8fc9bdd27170dc9</code>).
          </p>
          <p className="mt-2 text-xs text-zinc-400">
            Generation I foundational engineering has concluded within its accepted boundaries. VibeGraph
            remains actively available under responsible maintenance—it is not abandoned or discontinued.{' '}
            <a
              href="https://github.com/mohammadrehan1621/vibegraph"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              GitHub Repository
            </a>{' '}
            ·{' '}
            <a
              href="https://www.npmjs.com/package/vibegraph-mcp"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              npm Package
            </a>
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
              npm install -g vibegraph-mcp@0.3.2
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
            (local stdio execution; <code className="text-zinc-200">OBSERVATION</code> mode default;{' '}
            <code className="text-zinc-200">ADVANCED_GOVERNANCE_DEFERRED</code>; you remain responsible for reviewing all AI-generated outputs).
          </p>
        </section>

        {/* Available Tools */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <h2 className="text-sm font-semibold text-white">
            2. Canonical Exposed MCP Tools ({CANONICAL_MCP_TOOLS.length})
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Verified canonical baseline inventory ({CANONICAL_MCP_TOOLS.length}) + 31 Phase 4 governance tools for{' '}
            <code className="text-zinc-200">vibegraph-mcp@0.3.2</code>.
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
