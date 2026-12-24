import { useMemo, useState } from 'react';
import { ArrowRight, Bot, Cpu, Layers, ShieldAlert, ShieldCheck, Smartphone, Terminal, Workflow } from 'lucide-react';
import { pickRandomBgVideo } from '../utils/bgVideo';
import { Preloader } from '../components/Preloader';

interface HomePageProps {
  onOpenStudio: (preset: 'starter' | 'hexagon' | 'atelier' | 'agentic' | 'mobile' | 'security') => void;
  onOpenDocs: () => void;
  onOpenLegal: (tab: 'license' | 'privacy' | 'terms') => void;
}

export function HomePage({ onOpenStudio, onOpenDocs, onOpenLegal }: HomePageProps) {
  const bgVideo = useMemo(() => pickRandomBgVideo(), []);
  const [loading, setLoading] = useState(true);

  return (
    <div className="relative w-full text-zinc-100">
      <Preloader visible={loading} onDismiss={() => setLoading(false)} />
      <video
        autoPlay
        loop
        muted
        playsInline
        src={bgVideo}
        className="pointer-events-none fixed inset-0 h-full w-full object-cover"
      />
      <div className="pointer-events-none fixed inset-0 bg-[#0a0a0f]/35" />

      {/* Hero */}
      <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-6xl flex-col justify-between px-6 pt-12 pb-12">
        <div />

        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/50 bg-violet-600/25 px-3 py-1 text-xs font-medium text-violet-200">
            <Workflow className="h-3.5 w-3.5" />
            VibeGraph — Generation I Final Public Edition • AGPL-3.0-or-later
          </div>
          <h1 className="mt-6 font-serif text-6xl font-semibold tracking-tight text-white sm:text-8xl">
            VibeGraph
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm tracking-wide text-zinc-200 sm:text-base">
            The Blueprint Before the Prompt.
          </p>
          <p className="mx-auto mt-2 max-w-xl font-mono text-[11px] tracking-wider text-zinc-300 uppercase">
            Structured intent. Governed execution. Evidence-backed completion.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-serif text-2xl font-medium text-white">Visual Node &amp; MCP Lab</p>
            <p className="mt-2 font-mono text-[11px] leading-relaxed tracking-wider text-zinc-300 uppercase">
              STOP AI DRIFT &amp; GENERIC SLOP.<br />
              COMPILE AGENTS.MD, CLAUDE.MD &amp; SKILL.MD.<br />
              ENFORCE REAL BUILD &amp; SECURITY GATES.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenStudio('starter')}
                className="inline-flex items-center gap-2 border border-amber-400/50 bg-amber-500/15 px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-amber-300 uppercase transition-colors hover:bg-amber-400 hover:text-black"
              >
                Open Node Studio <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenDocs}
                className="inline-flex items-center gap-2 border border-white/20 bg-[#0a0a0f]/25 px-5 py-2.5 font-mono text-xs font-medium tracking-wider text-zinc-200 uppercase transition-colors hover:border-white/50"
              >
                <Terminal className="h-3.5 w-3.5 text-zinc-300" />
                Connect MCP
              </button>
            </div>
          </div>

          <div className="w-full max-w-xs rounded-xl border border-white/15 bg-[#0a0a0f]/25 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
            <div className="flex items-center justify-between font-mono text-[11px] text-amber-400">
              <span>59 MCP TOOLS</span>
              <span>v0.3.2</span>
            </div>
            <p className="mt-3 text-lg font-semibold text-white">Generation I Final Public Edition</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">
              MCP <code className="text-zinc-100">0.3.2</code> · Plugin{' '}
              <code className="text-zinc-100">1.2.0</code> · Intent Studio{' '}
              <code className="text-zinc-100">0.2.0</code>. Foundational engineering concluded within
              accepted boundaries; maintained responsibly.
            </p>
          </div>
        </div>
      </section>

      {/* Two Core Pipelines */}
      <section className="relative z-10 mx-auto grid max-w-5xl gap-5 px-6 pb-10 md:grid-cols-2">
        <div className="rounded-2xl border border-sky-500/30 bg-[#0a0a0f]/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:border-sky-400/60 hover:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <span className="rounded-md border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-300">
              SOFTWARE PIPELINE
            </span>
            <Cpu className="h-5 w-5 text-sky-400" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">Hexagon Engine (16 Nodes)</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            8 CW Software Execution nodes paired with 8 ACW Highstakes Checkpoints—covering
            Domain Spec, Core Architecture, State, Security, Tests, and Packaging.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {['Rust', 'Python', 'TypeScript', 'MCP'].map((tag) => (
              <span key={tag} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300">
                {tag}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onOpenStudio('hexagon')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200"
          >
            Load Hexagon in Studio <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-pink-500/30 bg-[#0a0a0f]/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:border-pink-400/60 hover:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <span className="rounded-md border border-pink-500/30 bg-pink-500/15 px-2 py-0.5 text-xs font-semibold text-pink-300">
              WEBSITE PIPELINE
            </span>
            <Layers className="h-5 w-5 text-pink-400" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">RQL Atelier (26 Nodes)</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            13 CW Website Execution nodes paired with 13 ACW Highstakes Checkpoints—covering
            Strategy, Brand, UX, Design System, Motion, SEO, and Security.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {['React', 'Next.js', 'Tailwind', 'SEO/GEO'].map((tag) => (
              <span key={tag} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300">
                {tag}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onOpenStudio('atelier')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-pink-300 hover:text-pink-200"
          >
            Load Atelier in Studio <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-violet-500/30 bg-[#0a0a0f]/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:border-violet-400/60 hover:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <span className="rounded-md border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-xs font-semibold text-violet-300">
              AI AGENT / RAG
            </span>
            <Bot className="h-5 w-5 text-violet-400" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">Agentic RAG (12 Nodes)</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            6 CW Execution + 6 ACW Checkpoints—covering Tool Sandboxing, Zod Schemas, RAG Retrieval,
            and Evals.
          </p>
          <button
            type="button"
            onClick={() => onOpenStudio('agentic')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-violet-200"
          >
            Load AI Agent in Studio <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-[#0a0a0f]/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:border-amber-400/60 hover:bg-white/[0.03]">
          <div className="flex items-center justify-between">
            <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
              MOBILE / PWA
            </span>
            <Smartphone className="h-5 w-5 text-amber-400" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">Mobile &amp; PWA (12 Nodes)</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            6 CW Execution + 6 ACW Checkpoints—covering Offline Storage, Touch UI, Service Workers,
            and Manifests.
          </p>
          <button
            type="button"
            onClick={() => onOpenStudio('mobile')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            Load Mobile in Studio <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-[#0a0a0f]/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:border-emerald-400/60 hover:bg-white/[0.03] md:col-span-2">
          <div className="flex items-center justify-between">
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
              SECURITY &amp; COMPLIANCE
            </span>
            <ShieldAlert className="h-5 w-5 text-emerald-400" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-white">Security &amp; DPDP Gate (12 Nodes)</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            6 CW Execution + 6 ACW Checkpoints—covering Threat Modeling, Secrets Hygiene, CSP/HSTS
            Headers, Input Validation, and DPDP/GDPR Consent.
          </p>
          <button
            type="button"
            onClick={() => onOpenStudio('security')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200"
          >
            Load Security in Studio <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Before vs After Strip */}
      <section className="relative z-10 mx-auto grid max-w-5xl gap-4 px-6 pb-14 sm:grid-cols-2">
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-5">
          <p className="text-xs font-semibold tracking-wider text-rose-300 uppercase">Without VibeGraph</p>
          <p className="mt-2 text-sm text-zinc-300">
            Agents hallucinate architecture, skip SEO &amp; security headers, and break working files on every prompt.
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5">
          <p className="text-xs font-semibold tracking-wider text-emerald-300 uppercase">With VibeGraph</p>
          <p className="mt-2 text-sm text-zinc-300">
            Deterministic node blueprint + real MCP build/test gates enforce 100% production readiness.
          </p>
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section className="relative z-10 mx-auto max-w-5xl px-6 pb-14">
        <div className="grid gap-4 rounded-2xl border border-white/10 bg-[#0a0a0f]/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] md:grid-cols-3">
          <div>
            <div className="text-xs font-semibold text-violet-400">01 / WIRE</div>
            <div className="mt-1 text-sm font-semibold text-white">Build Your Node Graph</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Connect Project Type, Stack, UI Craft, Modules, and Guardrails visually.
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-violet-400">02 / COMPILE</div>
            <div className="mt-1 text-sm font-semibold text-white">Export Universal Rules</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Download <code className="text-zinc-300">.zip</code> with AGENTS.md, .cursorrules,
              CLAUDE.md, and SKILL.md.
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> 03 / GATE
            </div>
            <div className="mt-1 text-sm font-semibold text-white">Verify via vibegraph-mcp</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Agents run real build/test gates and log benchmarks to{' '}
              <code className="text-zinc-300">.vibegraph/run-history.json</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Supported AI Agents */}
      <section className="relative z-10 mx-auto max-w-5xl px-6 pb-14 text-center">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-zinc-400 uppercase">
          Works With Every AI Coding Agent
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {['Antigravity', 'Cursor', 'Claude Code', 'Windsurf', 'GitHub Copilot'].map((agent) => (
            <span
              key={agent}
              className="rounded-full border border-white/10 bg-[#111119]/90 px-4 py-1.5 text-xs font-medium text-zinc-200"
            >
              {agent}
            </span>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#0a0a0f]/25 px-6 py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 text-xs text-zinc-400 sm:flex-row">
          <p>VibeGraph — Generation I Final Public Edition (v0.3.2 · AGPL-3.0-or-later)</p>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="https://github.com/mohammadrehan1621/vibegraph"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              GitHub
            </a>
            <a
              href="https://www.npmjs.com/package/vibegraph-mcp"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              npm
            </a>
            <button type="button" onClick={() => onOpenStudio('atelier')} className="hover:text-white">
              Website Studio
            </button>
            <button type="button" onClick={() => onOpenStudio('hexagon')} className="hover:text-white">
              Software Studio
            </button>
            <button type="button" onClick={onOpenDocs} className="hover:text-white">
              Docs &amp; MCP
            </button>
            <button type="button" onClick={() => onOpenLegal('license')} className="hover:text-white">
              License
            </button>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-white">
              Privacy
            </button>
            <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-white">
              Terms
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
