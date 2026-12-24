import { useMemo } from 'react';
import { ArrowRight, Bot, Cpu, Layers, Mail, ShieldAlert, ShieldCheck, Smartphone, Terminal, Workflow } from 'lucide-react';
import { pickRandomBgVideo } from '../utils/bgVideo';

interface HomePageProps {
  onOpenStudio: (preset: 'starter' | 'hexagon' | 'atelier' | 'agentic' | 'mobile' | 'security') => void;
  onOpenDocs: () => void;
  onOpenContact: () => void;
  onOpenLegal: (tab: 'license' | 'privacy' | 'terms') => void;
}

export function HomePage({ onOpenStudio, onOpenDocs, onOpenContact, onOpenLegal }: HomePageProps) {
  const bgVideo = useMemo(() => pickRandomBgVideo(), []);

  return (
    <div className="relative w-full bg-[#F5F2EE] text-[#050507]">
      {/* Restored dynamic cinematic R2 background video with soft-ivory readability veil */}
      <video
        data-testid="vg-bg-video-home"
        data-video-src={bgVideo}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        src={bgVideo}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover opacity-55"
      />
      <div className="pointer-events-none fixed inset-0 z-0 bg-[#F5F2EE]/70" />

      {/* Hero */}
      <section className="relative z-10 mx-auto flex max-w-6xl flex-col justify-between px-6 pt-16 pb-16 sm:pt-24 sm:pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#CC5500]/30 bg-[#FAF8F5] px-4 py-1.5 font-mono text-[11px] font-medium text-[#A64400]">
            <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
            VibeGraph — Generation I Final Public Edition · AGPL-3.0-or-later
          </div>
          <h1 className="mt-7 font-serif text-5xl font-semibold tracking-tight text-[#050507] sm:text-7xl">
            VibeGraph
          </h1>
          <p className="mx-auto mt-5 max-w-xl font-serif text-xl text-[#050507] sm:text-2xl">
            The Blueprint Before the Prompt.
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm font-medium tracking-wide text-[#524B44] sm:text-base">
            Structured intent. Governed execution. Evidence-backed completion.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenStudio('starter')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#050507] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#F5F2EE] uppercase transition-colors hover:bg-[#CC5500] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC5500]"
            >
              Open Node Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenDocs}
              className="inline-flex items-center gap-2 rounded-lg border border-[#050507]/20 bg-[#FAF8F5] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#050507] uppercase transition-colors hover:border-[#CC5500] hover:text-[#A64400] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC5500]"
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              Connect MCP
            </button>
            <button
              type="button"
              onClick={onOpenContact}
              className="inline-flex items-center gap-2 rounded-lg border border-[#050507]/20 bg-transparent px-5 py-3 font-mono text-xs font-semibold tracking-wider text-[#050507] uppercase transition-colors hover:border-[#CC5500] hover:text-[#A64400] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC5500]"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              ContactDesk
            </button>
          </div>
        </div>

        {/* Release Identity Strip */}
        <div className="mx-auto mt-14 grid w-full max-w-5xl gap-6 border-y border-[#E5E0D8] py-7 sm:grid-cols-3">
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#A64400] uppercase">
              Published Release
            </p>
            <p className="mt-1 font-serif text-xl font-semibold text-[#050507]">
              vibegraph-mcp@0.3.2
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#524B44]">
              Tag{' '}
              <a
                href="https://github.com/mohammadrehan1621/vibegraph/tree/v0.3.2-published"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono underline decoration-[#CC5500]/50 underline-offset-2 hover:text-[#A64400]"
              >
                v0.3.2-published
              </a>{' '}
              · 59 MCP tools
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#A64400] uppercase">
              Component Inventory
            </p>
            <p className="mt-1 font-serif text-xl font-semibold text-[#050507]">
              Plugin 1.2.0 · Studio 0.2.0
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#524B44]">
              28 canonical CW/ACW baseline + 31 Phase 4 governance tools.
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#A64400] uppercase">
              Maintenance Status
            </p>
            <p className="mt-1 font-serif text-xl font-semibold text-[#050507]">
              Responsibly Maintained
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#524B44]">
              Generation I foundational engineering concluded within accepted boundaries.
            </p>
          </div>
        </div>
      </section>

      {/* Five Verified Pipelines */}
      <section className="relative z-10 mx-auto max-w-6xl px-6 pb-16">
        <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-[#A64400] uppercase">
              Visual Node &amp; MCP Lab
            </p>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-[#050507]">
              Five Verified Engineering Pipelines
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#524B44]">
            Compile AGENTS.md, CLAUDE.md, .cursorrules, and SKILL.md from deterministic CW/ACW blueprints.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 transition-colors hover:border-[#0369A1]">
            <div className="flex items-center justify-between">
              <span className="rounded-md border border-[#0369A1]/25 bg-[#0369A1]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0369A1]">
                SOFTWARE PIPELINE
              </span>
              <Cpu className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-serif text-2xl font-semibold text-[#050507]">Hexagon Engine (16 Nodes)</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
              8 CW Software Execution nodes paired with 8 ACW Highstakes Checkpoints—covering
              Domain Spec, Core Architecture, State, Security, Tests, and Packaging.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {['Rust', 'Python', 'TypeScript', 'MCP'].map((tag) => (
                <span key={tag} className="rounded border border-[#E5E0D8] bg-[#F5F2EE] px-2 py-0.5 font-mono text-[11px] text-[#050507]">
                  {tag}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenStudio('hexagon')}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] hover:underline"
            >
              Load Hexagon in Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 transition-colors hover:border-[#BE185D]">
            <div className="flex items-center justify-between">
              <span className="rounded-md border border-[#BE185D]/25 bg-[#BE185D]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#BE185D]">
                WEBSITE PIPELINE
              </span>
              <Layers className="h-5 w-5 text-[#BE185D]" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-serif text-2xl font-semibold text-[#050507]">RQL Atelier (26 Nodes)</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
              13 CW Website Execution nodes paired with 13 ACW Highstakes Checkpoints—covering
              Strategy, Brand, UX, Design System, Motion, SEO, and Security.
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {['React', 'Astro', 'Tailwind', 'SEO/GEO'].map((tag) => (
                <span key={tag} className="rounded border border-[#E5E0D8] bg-[#F5F2EE] px-2 py-0.5 font-mono text-[11px] text-[#050507]">
                  {tag}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenStudio('atelier')}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE185D] hover:underline"
            >
              Load Atelier in Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 transition-colors hover:border-[#6D28D9]">
            <div className="flex items-center justify-between">
              <span className="rounded-md border border-[#6D28D9]/25 bg-[#6D28D9]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6D28D9]">
                AI AGENT / RAG
              </span>
              <Bot className="h-5 w-5 text-[#6D28D9]" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-serif text-2xl font-semibold text-[#050507]">Agentic RAG (12 Nodes)</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
              6 CW Execution + 6 ACW Checkpoints—covering Tool Sandboxing, Zod Schemas, RAG Retrieval,
              and Evals.
            </p>
            <button
              type="button"
              onClick={() => onOpenStudio('agentic')}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] hover:underline"
            >
              Load AI Agent in Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 transition-colors hover:border-[#A64400]">
            <div className="flex items-center justify-between">
              <span className="rounded-md border border-[#CC5500]/25 bg-[#CC5500]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#A64400]">
                MOBILE / PWA
              </span>
              <Smartphone className="h-5 w-5 text-[#A64400]" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-serif text-2xl font-semibold text-[#050507]">Mobile &amp; PWA (12 Nodes)</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
              6 CW Execution + 6 ACW Checkpoints—covering Offline Storage, Touch UI, Service Workers,
              and Manifests.
            </p>
            <button
              type="button"
              onClick={() => onOpenStudio('mobile')}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#A64400] hover:underline"
            >
              Load Mobile in Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 transition-colors hover:border-[#047857] md:col-span-2">
            <div className="flex items-center justify-between">
              <span className="rounded-md border border-[#047857]/25 bg-[#047857]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#047857]">
                SECURITY &amp; COMPLIANCE
              </span>
              <ShieldAlert className="h-5 w-5 text-[#047857]" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-serif text-2xl font-semibold text-[#050507]">Security &amp; DPDP Gate (12 Nodes)</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
              6 CW Execution + 6 ACW Checkpoints—covering Threat Modeling, Secrets Hygiene, CSP/HSTS
              Headers, Input Validation, and DPDP/GDPR Consent.
            </p>
            <button
              type="button"
              onClick={() => onOpenStudio('security')}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] hover:underline"
            >
              Load Security in Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Before vs After Strip */}
      <section className="relative z-10 mx-auto grid max-w-6xl gap-4 px-6 pb-16 sm:grid-cols-2">
        <div className="rounded-xl border border-[#B91C1C]/20 bg-[#FEF2F2] p-6">
          <p className="font-mono text-xs font-semibold tracking-wider text-[#991B1B] uppercase">Without VibeGraph</p>
          <p className="mt-2 text-sm leading-relaxed text-[#050507]">
            Agents can drift from architecture, skip SEO &amp; security checks, and rely on unverified self-reports.
          </p>
        </div>
        <div className="rounded-xl border border-[#047857]/25 bg-[#ECFDF5] p-6">
          <p className="font-mono text-xs font-semibold tracking-wider text-[#047857] uppercase">With VibeGraph</p>
          <p className="mt-2 text-sm leading-relaxed text-[#050507]">
            Deterministic node blueprints + executable MCP build/test gates record real command exit codes and source receipts.
          </p>
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section className="relative z-10 mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-6 rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-8 md:grid-cols-3">
          <div>
            <div className="font-mono text-xs font-semibold text-[#A64400]">01 / WIRE</div>
            <div className="mt-2 font-serif text-lg font-semibold text-[#050507]">Build Your Node Graph</div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#524B44]">
              Connect Project Type, Stack, UI Craft, Modules, and Guardrails visually.
            </p>
          </div>
          <div>
            <div className="font-mono text-xs font-semibold text-[#A64400]">02 / COMPILE</div>
            <div className="mt-2 font-serif text-lg font-semibold text-[#050507]">Export Universal Rules</div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#524B44]">
              Download <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">.zip</code> with AGENTS.md, .cursorrules,
              CLAUDE.md, and SKILL.md.
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-[#047857]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> 03 / GATE
            </div>
            <div className="mt-2 font-serif text-lg font-semibold text-[#050507]">Verify via vibegraph-mcp</div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#524B44]">
              Agents run configured build/test gates and log receipts to{' '}
              <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">.vibegraph/run-history.json</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Supported AI Agents */}
      <section className="relative z-10 mx-auto max-w-6xl px-6 pb-20 text-center">
        <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-[#524B44] uppercase">
          Compatible MCP Clients
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {['Antigravity', 'Cursor', 'Claude Code', 'Windsurf', 'GitHub Copilot'].map((agent) => (
            <span
              key={agent}
              className="rounded-full border border-[#D6CFC5] bg-[#FAF8F5] px-4 py-1.5 text-xs font-medium text-[#050507]"
            >
              {agent}
            </span>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#E5E0D8] bg-[#FAF8F5]/92 px-6 py-10 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-xs text-[#524B44] sm:flex-row">
          <p>
            VibeGraph — Generation I Final Public Edition (<code className="text-[#050507]">v0.3.2</code> · AGPL-3.0-or-later) · Rehan Quant Lab
          </p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <a
              href="https://github.com/mohammadrehan1621/vibegraph/tree/v0.3.2-published"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#A64400]"
            >
              GitHub Tag
            </a>
            <a
              href="https://www.npmjs.com/package/vibegraph-mcp"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#A64400]"
            >
              npm
            </a>
            <button type="button" onClick={onOpenDocs} className="hover:text-[#A64400]">
              Docs &amp; MCP
            </button>
            <button type="button" onClick={onOpenContact} className="hover:text-[#A64400]">
              ContactDesk
            </button>
            <a href="/.well-known/security.txt" className="hover:text-[#A64400]">
              Security
            </a>
            <button type="button" onClick={() => onOpenLegal('license')} className="hover:text-[#A64400]">
              License
            </button>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-[#A64400]">
              Privacy
            </button>
            <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-[#A64400]">
              Terms
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
