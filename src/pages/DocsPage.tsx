import { Check, Copy, Shield, Terminal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pickRandomBgVideo } from '../utils/bgVideo';

const MCP_JSON = `{
  "mcpServers": {
    "vibegraph": {
      "command": "node",
      "args": ["C:/Users/rehan/.gemini/antigravity/scratch/vibegraph/mcp-server/dist/index.js"]
    }
  }
}`;

const IDE_PATHS: Record<'Antigravity' | 'Cursor' | 'Claude Code', string> = {
  Antigravity: '~/.gemini/antigravity/mcp_config.json',
  Cursor: '~/.cursor/mcp.json',
  'Claude Code': '~/.claude/claude_desktop_config.json',
};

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
          <h1 className="text-3xl font-bold text-white">Docs &amp; MCP Server</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Connect <code className="text-zinc-200">vibegraph-mcp</code> to Antigravity, Cursor, or
            Claude Code so AI agents can pull pipelines and run real build/test gates.
          </p>
        </div>

        {/* MCP Config */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Terminal className="h-4 w-4 text-violet-400" />
              1. Add to your MCP Config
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
          <pre className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-[#0a0a0f]/25 p-4 font-mono text-xs text-zinc-300">
            {MCP_JSON}
          </pre>
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-400">
            By copying or running <code className="text-zinc-200">vibegraph-mcp</code>, you agree to the{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('license')}
              className="font-semibold text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              AGPLv3 / Commercial License
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="font-semibold text-amber-400 underline underline-offset-2 hover:text-amber-300"
            >
              Terms &amp; Conditions
            </button>{' '}
            (local stdio execution; you remain responsible for reviewing all AI-generated outputs).
          </p>
        </section>

        {/* Available Tools */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <h2 className="text-sm font-semibold text-white">2. Exposed MCP Tools</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              { name: 'list_presets', desc: 'Lists Hexagon (16) and Atelier (26) pipelines.' },
              { name: 'get_pipeline', desc: 'Returns ordered CW Execution + ACW Checkpoint steps.' },
              { name: 'run_gate_check', desc: 'Executes real build/test commands & logs duration/exit code.' },
              { name: 'get_benchmarks', desc: 'Reads .vibegraph/run-history.json for pass rate & avg ms.' },
            ].map((t) => (
              <div key={t.name} className="rounded-xl border border-white/10 bg-[#0a0a0f]/25 p-3.5">
                <code className="text-xs font-semibold text-violet-300">{t.name}</code>
                <p className="mt-1 text-xs text-zinc-400">{t.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* License */}
        <section className="rounded-2xl border border-white/10 bg-[#0a0a0f]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield className="h-4 w-4 text-emerald-400" />
            License: AGPLv3 + Commercial Dual-License
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Free for personal, research, educational, and open-source use under AGPLv3. A separate
            Commercial License is required to embed or monetize VibeGraph inside a closed-source
            proprietary product.
          </p>
        </section>
      </div>
    </div>
  );
}
