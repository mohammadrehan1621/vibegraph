import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
} from '@xyflow/react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Menu,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AGENTIC_PIPELINE_PRESET,
  ATELIER_WEBSITE_PRESET,
  CATEGORY_META,
  HEXAGON_SOFTWARE_PRESET,
  INITIAL_EDGES,
  INITIAL_NODES,
  MOBILE_PIPELINE_PRESET,
  NODE_CATALOG,
  SECURITY_PIPELINE_PRESET,
  type NodeCategory,
  type SkillNodeData,
  type SkillNodeTemplate,
} from './data/nodeCatalog';
import { compileGraph } from './engine/compiler';
import { importMarkdownToPipeline } from './engine/mdImporter';
import { SkillNode } from './components/SkillNode';
import { HomePage } from './pages/HomePage';
import { DocsPage } from './pages/DocsPage';
import { EvidencePage } from './pages/EvidencePage';
import { StudioPage } from './pages/StudioPage';
import { GovernancePage } from './pages/GovernancePage';
import { LegalPage, type LegalTab } from './pages/LegalPage';
import { ContactPage } from './pages/ContactPage';
import { Preloader } from './components/Preloader';

type PageView =
  | 'home'
  | 'website-studio'
  | 'software-studio'
  | 'agentic-studio'
  | 'mobile-studio'
  | 'security-studio'
  | 'custom-studio'
  | 'docs'
  | 'why'
  | 'evidence'
  | 'studio'
  | 'governance'
  | 'legal'
  | 'contact';

const PIPELINE_STUDIO_PAGES: ReadonlySet<PageView> = new Set([
  'website-studio',
  'software-studio',
  'agentic-studio',
  'mobile-studio',
  'security-studio',
  'custom-studio',
]);

function isPipelineStudioPage(p: PageView): boolean {
  return PIPELINE_STUDIO_PAGES.has(p);
}

const VALID_PAGES: ReadonlySet<string> = new Set<PageView>([
  'home',
  'website-studio',
  'software-studio',
  'agentic-studio',
  'mobile-studio',
  'security-studio',
  'custom-studio',
  'docs',
  'why',
  'evidence',
  'studio',
  'governance',
  'legal',
  'contact',
]);

function resolvePageFromLocation(): PageView {
  if (typeof window === 'undefined') return 'home';
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname === '/studio') return 'studio';
  if (pathname === '/docs') return 'docs';
  if (pathname === '/why') return 'why';
  if (pathname === '/evidence') return 'evidence';
  if (pathname === '/contact') return 'contact';
  const params = new URLSearchParams(window.location.search);
  const qp = params.get('page');
  if (qp && VALID_PAGES.has(qp)) {
    return qp as PageView;
  }
  return 'home';
}

const STUDIO_BG_IMAGES: Record<string, string> = {
  'website-studio': '/studio-website.jpg',
  'software-studio': '/studio-software.jpg',
  'agentic-studio': '/studio-agentic.jpg',
  'mobile-studio': '/studio-mobile.jpg',
  'security-studio': '/studio-security.jpg',
  'custom-studio': '/studio-custom.jpg',
};
type ExportTab = 'agentsMd' | 'cursorRules' | 'claudeMd' | 'skillMd' | 'mcpConfig';

const TAB_LABELS: { key: ExportTab; label: string; filename: string }[] = [
  { key: 'agentsMd', label: 'AGENTS.md', filename: 'AGENTS.md' },
  { key: 'cursorRules', label: '.cursorrules', filename: '.cursorrules' },
  { key: 'claudeMd', label: 'CLAUDE.md', filename: 'CLAUDE.md' },
  { key: 'skillMd', label: 'SKILL.md', filename: 'SKILL.md' },
  { key: 'mcpConfig', label: 'MCP', filename: 'mcp_config.json' },
];

const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "vibegraph": {
      "command": "npx",
      "args": ["-y", "vibegraph-mcp@0.3.2"]
    }
  }
}`;

const nodeTypes = { skillNode: SkillNode };

export function App() {
  const [page, setPage] = useState<PageView>(() => resolvePageFromLocation());
  const [legalTab, setLegalTab] = useState<LegalTab>('license');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [theme] = useState<'dark' | 'light'>('dark');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [preloaderVisible, setPreloaderVisible] = useState<boolean>(() => resolvePageFromLocation() === 'home');
  const scrollWrapperRef = useRef<HTMLDivElement>(null);

  const navigateTo = useCallback((nextPage: PageView) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
      const targetUrl =
        nextPage === 'studio'
          ? '/studio'
          : nextPage === 'contact'
            ? '/contact'
            : nextPage === 'home'
            ? '/'
            : `/?page=${nextPage}`;
      if (window.location.pathname + window.location.search !== targetUrl) {
        window.history.pushState({ page: nextPage }, '', targetUrl);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setPage(resolvePageFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (PIPELINE_STUDIO_PAGES.has(page)) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const wrapper = scrollWrapperRef.current;
    if (!wrapper) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
    });
    lenisRef.current = lenis;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            lenis.resize();
          })
        : null;
    resizeObserver?.observe(wrapper);

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      lenis.destroy();
      if (lenisRef.current === lenis) {
        lenisRef.current = null;
      }
    };
  }, [page]);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (mobileMenuOpen) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [mobileMenuOpen]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<SkillNodeData>>(INITIAL_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState(INITIAL_EDGES);
  const [projectName, setProjectName] = useState('Acme SaaS');
  const [activeTab, setActiveTab] = useState<ExportTab>('agentsMd');
  const [copied, setCopied] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customCategory, setCustomCategory] = useState<NodeCategory>('module');
  const [customRule, setCustomRule] = useState('');

  const onConnect = useCallback(
    (connection: Connection) =>
      setEdges((eds) => addEdge({ ...connection, animated: true }, eds)),
    [setEdges]
  );

  const addNodeFromTemplate = (tpl: SkillNodeTemplate) => {
    const id = `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offset = (nodes.length % 5) * 32;
    const newNode: Node<SkillNodeData> = {
      id,
      type: 'skillNode',
      position: { x: 220 + offset, y: 100 + offset },
      data: {
        templateId: tpl.id,
        label: tpl.label,
        category: tpl.category,
        summary: tpl.summary,
        strictMode: true,
        rules: tpl.rules,
        antiPatterns: tpl.antiPatterns,
        buildStep: tpl.buildStep,
        conflictsWith: tpl.conflictsWith,
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const addCustomNode = () => {
    if (!customLabel.trim()) return;
    const id = `custom-${Date.now()}`;
    const newNode: Node<SkillNodeData> = {
      id,
      type: 'skillNode',
      position: { x: 260, y: 140 },
      data: {
        templateId: id,
        label: customLabel.trim(),
        category: customCategory,
        summary: 'Custom user-defined engineering node.',
        strictMode: true,
        rules: [customRule.trim() || `Follow strict engineering standards for ${customLabel.trim()}.`],
        antiPatterns: [`Do not skip verification for ${customLabel.trim()}.`],
        buildStep: `Implement and verify ${customLabel.trim()}.`,
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setCustomLabel('');
    setCustomRule('');
    setShowCustomForm(false);
  };

  const resetStarter = () => {
    setNodes(INITIAL_NODES);
    setEdges(INITIAL_EDGES);
  };

  const loadWebsiteAtelier = () => {
    setNodes(ATELIER_WEBSITE_PRESET.nodes);
    setEdges(ATELIER_WEBSITE_PRESET.edges);
  };

  const loadSoftwareHexagon = () => {
    setNodes(HEXAGON_SOFTWARE_PRESET.nodes);
    setEdges(HEXAGON_SOFTWARE_PRESET.edges);
  };

  const clearCanvas = () => {
    setNodes([]);
    setEdges([]);
  };

  const compiled = useMemo(
    () => compileGraph(nodes, edges, projectName),
    [nodes, edges, projectName]
  );

  const activeContent =
    activeTab === 'mcpConfig' ? MCP_CONFIG_SNIPPET : compiled[activeTab];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    zip.file('AGENTS.md', compiled.agentsMd);
    zip.file('.cursorrules', compiled.cursorRules);
    zip.file('CLAUDE.md', compiled.claudeMd);
    zip.file('SKILL.md', compiled.skillMd);
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'vibegraph'}-skills.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categories: NodeCategory[] = ['project', 'stack', 'design', 'module', 'production'];
  const isIntentStudio = page === 'studio';
  const isPipelineStudio = isPipelineStudioPage(page);

  return (
    <div
      data-theme={theme}
      className={`relative flex w-full flex-col transition-colors ${
        !isPipelineStudio
          ? isIntentStudio
            ? 'min-h-screen bg-[#dbeafe] text-[#0F172A]'
            : 'min-h-screen bg-[#F5F2EE] text-[#050507]'
          : 'h-screen overflow-hidden bg-[#0a0a0f] text-zinc-100'
      }`}
    >
      <Preloader visible={preloaderVisible} onDismiss={() => setPreloaderVisible(false)} />
      {STUDIO_BG_IMAGES[page] && (
        <>
          <img
            src={STUDIO_BG_IMAGES[page]}
            alt=""
            className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover"
          />
          <div className="pointer-events-none fixed inset-0 z-0 bg-[#0a0a0f]/25" />
        </>
      )}
      {/* Top Bar */}
      <header className={`${isIntentStudio ? 'relative bg-transparent' : isPipelineStudio ? 'sticky top-0 bg-transparent' : 'sticky top-0 border-b border-[#E5E0D8] bg-[#F5F2EE]/95 backdrop-blur-md'} z-50 shrink-0`}>
        <div className="flex h-14 items-center justify-between px-4 sm:px-6 lg:justify-center">
          <span
            className={`text-[11px] font-semibold tracking-[0.22em] uppercase lg:hidden ${
              isIntentStudio
                ? 'text-white drop-shadow-[0_1px_6px_rgba(12,45,92,0.75)]'
                : isPipelineStudio ? 'text-amber-400' : 'text-[#A64400]'
            }`}
          >
            {page === 'studio'
              ? 'INTENT STUDIO'
              : page === 'home'
                ? 'VIBEGRAPH'
                : page.replace('-studio', '').replace('-', ' ').toUpperCase()}
          </span>

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border px-2.5 text-xs font-medium lg:hidden ${
              isIntentStudio
                ? 'border-white/50 bg-[#0F172A]/25 text-white backdrop-blur-sm'
                : isPipelineStudio ? 'border-white/15 bg-white/5 text-zinc-200' : 'border-[#D6CFC5] bg-[#FAF8F5] text-[#050507]'
            }`}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <nav
            aria-label="Primary navigation"
            className={`${
              mobileMenuOpen
                ? `fixed top-14 right-0 left-0 z-50 flex flex-col gap-1 border-b p-4 shadow-xl lg:static lg:flex-row lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none ${
                    isIntentStudio
                      ? 'border-white/80 bg-white/95 backdrop-blur-xl'
                      : isPipelineStudio ? 'border-white/10 bg-[#0e0e15]/95 backdrop-blur-xl' : 'border-[#E5E0D8] bg-[#FAF8F5] backdrop-blur-xl'
                  }`
                : 'hidden lg:flex'
            } min-w-0 items-stretch gap-1 lg:items-center lg:gap-5`}
          >
            {(
              [
                { id: 'home', label: 'HOME' },
                { id: 'website-studio', label: 'WEBSITE' },
                { id: 'software-studio', label: 'SOFTWARE' },
                { id: 'agentic-studio', label: 'AI AGENT' },
                { id: 'mobile-studio', label: 'MOBILE' },
                { id: 'security-studio', label: 'SECURITY' },
                { id: 'custom-studio', label: 'CUSTOM' },
                { id: 'docs', label: 'DOCS & MCP' },
                { id: 'why', label: 'WHY VIBEGRAPH' },
                { id: 'evidence', label: 'EVIDENCE' },
                { id: 'studio', label: 'INTENT STUDIO' },
                { id: 'contact', label: 'CONTACT' },
              ] as const
            ).map((item) => {
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    if (item.id === 'website-studio' && page !== 'website-studio') {
                      loadWebsiteAtelier();
                    } else if (item.id === 'software-studio' && page !== 'software-studio') {
                      loadSoftwareHexagon();
                    } else if (item.id === 'agentic-studio' && page !== 'agentic-studio') {
                      setNodes(AGENTIC_PIPELINE_PRESET.nodes);
                      setEdges(AGENTIC_PIPELINE_PRESET.edges);
                    } else if (item.id === 'mobile-studio' && page !== 'mobile-studio') {
                      setNodes(MOBILE_PIPELINE_PRESET.nodes);
                      setEdges(MOBILE_PIPELINE_PRESET.edges);
                    } else if (item.id === 'security-studio' && page !== 'security-studio') {
                      setNodes(SECURITY_PIPELINE_PRESET.nodes);
                      setEdges(SECURITY_PIPELINE_PRESET.edges);
                    } else if (item.id === 'custom-studio' && page !== 'custom-studio') {
                      setNodes(INITIAL_NODES);
                      setEdges(INITIAL_EDGES);
                    }
                    navigateTo(item.id);
                  }}
                  className={`min-h-[40px] shrink-0 rounded px-2 text-left text-[11px] font-medium tracking-[0.22em] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 lg:min-h-[36px] lg:px-1 lg:text-center ${
                    isIntentStudio
                      ? mobileMenuOpen
                        ? isActive
                          ? 'font-semibold text-[#1E3A8A] underline decoration-[#1E3A8A]/70 decoration-2 underline-offset-4 focus-visible:outline-[#1E3A8A]'
                          : 'text-[#0F172A]/85 hover:text-[#0F172A] focus-visible:outline-[#1E3A8A]'
                        : isActive
                          ? 'font-semibold text-white underline decoration-white/90 decoration-2 underline-offset-8 drop-shadow-[0_1px_6px_rgba(12,45,92,0.75)] focus-visible:outline-white'
                          : 'text-white/90 hover:text-white drop-shadow-[0_1px_6px_rgba(12,45,92,0.75)] focus-visible:outline-white'
                      : isPipelineStudio
                        ? isActive
                          ? 'text-amber-400 focus-visible:outline-amber-400'
                          : 'text-zinc-300 hover:text-white focus-visible:outline-white'
                        : isActive
                          ? 'font-semibold text-[#A64400] underline decoration-[#CC5500] decoration-2 underline-offset-8 focus-visible:outline-[#CC5500]'
                          : 'text-[#524B44] hover:text-[#050507] focus-visible:outline-[#CC5500]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Pipeline Studio Toolbar â€” ONLY mounted on the 6 React Flow engineering studio pages */}
      {isPipelineStudio && (
        <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-white/10 bg-transparent px-4 py-2">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Project name..."
            className="h-8 w-40 rounded-lg border border-white/10 bg-[#14141e] px-2.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
          />
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
          >
            Import .md
          </button>
          <button
            type="button"
            onClick={resetStarter}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#14141e] px-2.5 text-xs text-zinc-300 hover:bg-white/5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Starter
          </button>
          <button
            type="button"
            onClick={clearCanvas}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#14141e] px-2.5 text-xs text-zinc-300 hover:bg-white/5"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Download className="h-3.5 w-3.5" />
            Export .zip
          </button>
        </div>
      )}

      {/* Standalone Pages */}
      {!isPipelineStudio && (
        <div ref={scrollWrapperRef} className="flex flex-1 flex-col">
          {page === 'home' && (
            <HomePage
              onOpenStudio={(preset) => {
                if (preset === 'hexagon') {
                  loadSoftwareHexagon();
                  navigateTo('software-studio');
                } else if (preset === 'atelier') {
                  loadWebsiteAtelier();
                  navigateTo('website-studio');
                } else if (preset === 'agentic') {
                  setNodes(AGENTIC_PIPELINE_PRESET.nodes);
                  setEdges(AGENTIC_PIPELINE_PRESET.edges);
                  navigateTo('agentic-studio');
                } else if (preset === 'mobile') {
                  setNodes(MOBILE_PIPELINE_PRESET.nodes);
                  setEdges(MOBILE_PIPELINE_PRESET.edges);
                  navigateTo('mobile-studio');
                } else if (preset === 'security') {
                  setNodes(SECURITY_PIPELINE_PRESET.nodes);
                  setEdges(SECURITY_PIPELINE_PRESET.edges);
                  navigateTo('security-studio');
                } else {
                  resetStarter();
                  navigateTo('custom-studio');
                }
              }}
              onOpenDocs={() => navigateTo('docs')}
              onOpenContact={() => navigateTo('contact')}
              onOpenLegal={(tab) => {
                setLegalTab(tab);
                navigateTo('legal');
              }}
            />
          )}
          {page === 'studio' && <StudioPage />}
          {page === 'evidence' && <EvidencePage />}
          {page === 'governance' && <GovernancePage />}
          {page === 'why' && (
            <div className="min-h-[calc(100vh-3.5rem)] bg-[#F5F2EE] px-6 py-16 text-[#050507]">
              <div className="mx-auto max-w-5xl">
                <p className="font-mono text-xs font-medium tracking-[0.22em] text-[#A64400] uppercase">
                  VibeGraph · Architecture &amp; Evidence
                </p>
                <h1 className="mt-3 font-serif text-4xl font-semibold sm:text-5xl">
                  Why VibeGraph Exists
                </h1>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#524B44]">
                  The blueprint before the prompt. Structured intent. Governed execution. Evidence-backed
                  completion—built around explicit CW/ACW requirements, verifiable gate checks, and recorded
                  execution receipts.
                </p>
                <div className="mt-12 grid gap-6 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6">
                    <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-[#A64400] uppercase">
                      01 · Problem Scope
                    </p>
                    <h2 className="mt-2 font-serif text-2xl font-semibold text-[#050507]">Replacing Unverified Self-Reports</h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
                      AI coding agents frequently claim tasks are finished without running clean builds
                      or checking contracts. VibeGraph records command exit codes, working-tree digests,
                      and task receipts.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6">
                    <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-[#A64400] uppercase">
                      02 · Verified Footprint
                    </p>
                    <h2 className="mt-2 font-serif text-2xl font-semibold text-[#050507]">5 Pipelines · 78 Nodes · 59 MCP Tools</h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
                      Compiles AGENTS.md, CLAUDE.md, .cursorrules, and SKILL.md, and exposes 59 MCP tools in{' '}
                      <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">vibegraph-mcp@0.3.2</code>{' '}
                      (28 canonical CW/ACW baseline + 31 Phase 4 governance tools) including{' '}
                      <code className="text-[#050507]">run_gate_check</code>,{' '}
                      <code className="text-[#050507]">register_task_contract</code>, and{' '}
                      <code className="text-[#050507]">validate_task_completion</code>.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6">
                    <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-[#A64400] uppercase">
                      03 · Verification Mechanism
                    </p>
                    <h2 className="mt-2 font-serif text-2xl font-semibold text-[#050507]">Real Disk &amp; Build Gates</h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
                      Instead of relying solely on ungrounded model summaries, VibeGraph executes configured
                      build/test commands, checks Git source state, and flags stale receipts on workspace drift.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6">
                    <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-[#A64400] uppercase">
                      04 · Scope &amp; Limitations
                    </p>
                    <h2 className="mt-2 font-serif text-2xl font-semibold text-[#050507]">Documented Engineering Boundaries</h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#524B44]">
                      Native lifecycle hooks default to <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">OBSERVATION</code>{' '}
                      mode and local receipts operate within the same OS-user trust boundary. You remain
                      responsible for reviewing generated outputs and security posture.
                    </p>
                  </div>
                </div>
                <div className="mt-12 border-t border-[#E5E0D8] pt-8">
                  <p className="font-mono text-xs font-semibold tracking-[0.2em] text-[#A64400] uppercase">
                    Connected Ecosystem
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <a
                      href="https://press.rehanquantlab.com"
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-[#D6CFC5] bg-[#FAF8F5] px-4 py-2 font-mono text-xs font-medium text-[#050507] hover:border-[#CC5500] hover:text-[#A64400]"
                    >
                      RQL Press (press.rehanquantlab.com) ↗
                    </a>
                    <a
                      href="https://rehanquantlab.com"
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-[#D6CFC5] bg-[#FAF8F5] px-4 py-2 font-mono text-xs font-medium text-[#050507] hover:border-[#CC5500] hover:text-[#A64400]"
                    >
                      Rehan Quant Lab (rehanquantlab.com) ↗
                    </a>
                    <a
                      href="https://studio.rehanquantlab.com"
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-[#D6CFC5] bg-[#FAF8F5] px-4 py-2 font-mono text-xs font-medium text-[#050507] hover:border-[#CC5500] hover:text-[#A64400]"
                    >
                      RQL Studio (studio.rehanquantlab.com) ↗
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}

          {page === 'docs' && (
            <DocsPage
              onOpenLegal={(tab) => {
                setLegalTab(tab);
                navigateTo('legal');
              }}
            />
          )}
          {page === 'legal' && <LegalPage tab={legalTab} onChangeTab={setLegalTab} />}
          {page === 'contact' && <ContactPage onOpenPrivacy={() => { setLegalTab('privacy'); navigateTo('legal'); }} />}
        </div>
      )}

      {/* Main 3-Pane Studio â€” ONLY mounted on the 6 pipeline studio pages */}
      {isPipelineStudio && (
        <div className="relative z-10 flex flex-1 flex-col overflow-y-auto">
          {/* Top Node Palette */}
          <aside className="w-full shrink-0 border-b border-white/10 bg-[#0a0a0f]/25 px-4 py-3">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Click to Add Nodes
              </span>
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="rounded border border-violet-500/30 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-medium text-violet-300 hover:bg-violet-500/25"
              >
                + Custom
              </button>
            </div>

            {showCustomForm && (
              <div className="mb-4 space-y-2 rounded-lg border border-violet-500/30 bg-[#14141e] p-2.5">
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Node name (e.g. Stripe)..."
                  className="w-full rounded border border-white/10 bg-[#0a0a0f] px-2 py-1 text-xs text-zinc-100 outline-none focus:border-violet-500"
                />
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as NodeCategory)}
                  className="w-full rounded border border-white/10 bg-[#0a0a0f] px-2 py-1 text-xs text-zinc-200 outline-none"
                >
                  <option value="project">Project Type</option>
                  <option value="stack">Tech Stack</option>
                  <option value="design">UI &amp; Design</option>
                  <option value="module">Core Module</option>
                  <option value="production">Production &amp; QA</option>
                </select>
                <input
                  type="text"
                  value={customRule}
                  onChange={(e) => setCustomRule(e.target.value)}
                  placeholder="Key rule..."
                  className="w-full rounded border border-white/10 bg-[#0a0a0f] px-2 py-1 text-xs text-zinc-100 outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={addCustomNode}
                  className="w-full rounded bg-violet-600 py-1 text-xs font-medium text-white hover:bg-violet-500"
                >
                  Add to Canvas
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {categories.map((cat) => {
                const items = NODE_CATALOG.filter((t) => t.category === cat);
                const meta = CATEGORY_META[cat];
                return (
                  <div key={cat}>
                    <div className="mb-1.5 text-xs font-semibold text-zinc-300">{meta.title}</div>
                    <div className="space-y-1.5">
                      {items.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => addNodeFromTemplate(tpl)}
                          className="group flex w-full items-start justify-between rounded-lg border border-white/10 bg-[#14141e] p-2 text-left transition-colors hover:border-violet-500/40 hover:bg-[#191926]"
                        >
                          <div className="pr-2">
                            <div className="text-xs font-medium text-zinc-200">{tpl.label}</div>
                            <div className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500">
                              {tpl.summary}
                            </div>
                          </div>
                          <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-violet-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Center Visual Node Canvas */}
          <main className="relative h-[78vh] min-h-[560px] w-full shrink-0 bg-transparent">
            <ReactFlow
              key={page}
              fitView
              defaultEdgeOptions={{ animated: true, style: { stroke: '#a78bfa', strokeWidth: 1.5 } }}
              className="bg-transparent"
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              nodeTypes={nodeTypes}
              colorMode={theme}
            >
              <Background color="#232334" gap={20} size={1} />
              <Controls />
              <MiniMap
                nodeColor={(n) => {
                  const cat = (n.data as SkillNodeData)?.category ?? 'project';
                  return CATEGORY_META[cat].accent;
                }}
              />
            </ReactFlow>
          </main>

          {/* Right Live Compiler Output */}
          <aside className="flex w-full shrink-0 flex-col border-t border-white/10 bg-[#0a0a0f]/25">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
              <div className="flex gap-1">
                {TAB_LABELS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      activeTab === tab.key
                        ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                        : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-[#14141e] px-2 py-1 text-xs text-zinc-300 hover:bg-white/5"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>

            {compiled.warnings.length > 0 && (
              <div className="border-b border-amber-500/20 bg-amber-500/10 px-3 py-2">
                {compiled.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <pre className="flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-zinc-300 whitespace-pre-wrap">
              {activeContent}
            </pre>
          </aside>
        </div>
      )}
      {isPipelineStudio && showImportModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0e0e15] p-6 text-zinc-100 shadow-2xl">
            <h2 className="text-lg font-bold text-white">Import SKILL.md / AGENTS.md / .cursorrules</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Automatically converts headings &amp; bullet rules into CW Execution + ACW Checkpoint nodes, deduplicates repeats, and flags conflicts.
            </p>
            <textarea
              rows={8}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="## Frontend Rules&#10;- Use TypeScript strict mode&#10;- Never hardcode API keys"
              className="mt-4 w-full rounded-lg border border-white/15 bg-[#0a0a0f] p-3 font-mono text-xs text-zinc-200 outline-none focus:border-violet-500"
            />
            {importNotice && (
              <p className="mt-2 text-xs text-amber-300">{importNotice}</p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportNotice(null);
                }}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs text-zinc-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = importMarkdownToPipeline(importText);
                  if (res.nodes.length === 0) {
                    setImportNotice('No bullet rules (- or *) found. Add at least one rule.');
                    return;
                  }
                  setNodes(res.nodes);
                  setEdges(res.edges);
                  navigateTo('custom-studio');
                  setImportNotice(
                    `Imported ${res.nodes.length} nodes (${res.dedupedCount} duplicates removed${
                      res.conflicts.length ? `, Conflicts: ${res.conflicts.join('; ')}` : ', 0 conflicts'
                    }).`
                  );
                  setShowImportModal(false);
                }}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Compile to Nodes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
