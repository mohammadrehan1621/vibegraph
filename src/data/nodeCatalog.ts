import type { Node, Edge } from '@xyflow/react';

export type NodeCategory = 'project' | 'stack' | 'design' | 'module' | 'production';

export interface SkillNodeData extends Record<string, unknown> {
  templateId: string;
  label: string;
  category: NodeCategory;
  summary: string;
  strictMode: boolean;
  rules: string[];
  antiPatterns: string[];
  buildStep: string;
  conflictsWith?: string[];
}

export interface SkillNodeTemplate {
  id: string;
  label: string;
  category: NodeCategory;
  summary: string;
  rules: string[];
  antiPatterns: string[];
  buildStep: string;
  conflictsWith?: string[];
}

export const CATEGORY_META: Record<
  NodeCategory,
  { title: string; badge: string; border: string; accent: string }
> = {
  project: {
    title: '1. Project Type',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    border: 'border-violet-500/40',
    accent: '#8b5cf6',
  },
  stack: {
    title: '2. Tech Stack',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    border: 'border-sky-500/40',
    accent: '#0ea5e9',
  },
  design: {
    title: '3. UI & Design Craft',
    badge: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    border: 'border-pink-500/40',
    accent: '#ec4899',
  },
  module: {
    title: '4. Core Modules',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    border: 'border-emerald-500/40',
    accent: '#10b981',
  },
  production: {
    title: '5. Production & QA',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    border: 'border-amber-500/40',
    accent: '#f59e0b',
  },
};

export const NODE_CATALOG: SkillNodeTemplate[] = [
  // Project Types
  {
    id: 'proj-saas',
    label: 'SaaS Web App',
    category: 'project',
    summary: 'Multi-user web app with dashboard, auth, and billing.',
    rules: [
      'Separate public marketing routes from authenticated app routes.',
      'Keep business logic in typed service/domain modules, never inside UI components.',
      'Every async mutation must show loading, success, and recoverable error states.',
    ],
    antiPatterns: [
      'Do not mix marketing landing page styles into the app dashboard.',
      'Never trust client-side state for authorization or billing checks.',
    ],
    buildStep: 'Scaffold route structure (public vs. app) and shared domain types first.',
  },
  {
    id: 'proj-landing',
    label: 'High-Craft Website',
    category: 'project',
    summary: 'Conversion-focused marketing site or product showcase.',
    rules: [
      'Above-the-fold must state the value proposition, primary CTA, and visual proof in < 3 seconds.',
      'Optimize all images, fonts, and animations for zero layout shift (CLS = 0).',
      'Use semantic HTML landmarks (<header>, <main>, <section>, <footer>).',
    ],
    antiPatterns: [
      'No generic Lorem Ipsum or vague "Revolutionize your workflow" headlines.',
      'No heavy blocking scripts or unoptimized hero videos.',
    ],
    buildStep: 'Build the content hierarchy and responsive grid before adding motion.',
  },
  {
    id: 'proj-desktop',
    label: 'Native Desktop App',
    category: 'project',
    summary: 'Lightweight local-first desktop app without Electron bloat.',
    rules: [
      'Keep UI responsive on the main thread; offload heavy I/O or network calls to background workers.',
      'Persist user settings and state atomically to local app data.',
    ],
    antiPatterns: [
      'Never block the UI thread with synchronous file or network I/O.',
      'Do not hardcode OS-specific paths; use standard platform directories.',
    ],
    buildStep: 'Set up app state, local persistence, and main window shell first.',
  },

  // Tech Stacks
  {
    id: 'stack-nextjs',
    label: 'Next.js + Tailwind',
    category: 'stack',
    summary: 'App Router, TypeScript strict mode, Tailwind CSS.',
    rules: [
      'Default to Server Components; add "use client" only at interactive leaf nodes.',
      'Validate all API/Server Action inputs with Zod schemas.',
      'Use strict TypeScript—no `any` or silent type assertions.',
    ],
    antiPatterns: [
      'Do not fetch data inside useEffect when a Server Component or route handler fits.',
      'Never expose server-only env vars to client bundles.',
    ],
    buildStep: 'Initialize TypeScript strict config, Tailwind theme tokens, and app layout.',
    conflictsWith: ['stack-rust-egui'],
  },
  {
    id: 'stack-vite-react',
    label: 'React + Vite + TS',
    category: 'stack',
    summary: 'Fast client-side SPA or static web app.',
    rules: [
      'Keep components small, single-purpose, and co-located with their types.',
      'Use clean custom hooks for state and side effects.',
    ],
    antiPatterns: [
      'Avoid prop-drilling beyond 2 levels; use context or lightweight store.',
    ],
    buildStep: 'Configure Vite, TypeScript strict mode, and base design tokens.',
    conflictsWith: ['stack-rust-egui'],
  },
  {
    id: 'stack-rust-egui',
    label: 'Rust + egui (eframe)',
    category: 'stack',
    summary: 'Ultra-fast native GUI in Rust (~20–40 MB RAM).',
    rules: [
      'Bind UI inputs directly to mutable state structs; never clone config into local frame variables.',
      'Run `cargo clippy -- -D warnings` and `cargo test` after every structural edit.',
    ],
    antiPatterns: [
      'Never allocate or spawn threads inside the immediate-mode `update()` loop.',
    ],
    buildStep: 'Define `AppState` struct, persistence layer, and `eframe::App` shell.',
    conflictsWith: ['stack-nextjs', 'stack-vite-react', 'prod-seo'],
  },
  {
    id: 'stack-python-fastapi',
    label: 'Python + FastAPI',
    category: 'stack',
    summary: 'Async Python APIs with Pydantic v2 & typed schemas.',
    rules: [
      'Use Pydantic v2 models for all request/response validation.',
      'Keep route handlers thin; put business logic in service modules.',
    ],
    antiPatterns: [
      'Never block the async event loop with synchronous requests or heavy CPU work.',
    ],
    buildStep: 'Set up FastAPI app, Pydantic schemas, and healthcheck route.',
  },

  // UI & Design Craft
  {
    id: 'ui-antislop',
    label: 'Anti-Slop Editorial UI',
    category: 'design',
    summary: 'Crisp typography, intentional whitespace, zero generic AI look.',
    rules: [
      'Use a disciplined 2-font pairing (e.g., Inter/Geist + JetBrains Mono) and a strict 4px/8px spacing scale.',
      'Limit accent colors to 1 primary + 1 subtle surface highlight.',
      'Every card and button must have clear hover, focus-visible, and active states.',
    ],
    antiPatterns: [
      'No rainbow gradients, no gratuitous glow blobs, no generic purple-on-white SaaS clichés.',
      'No walls of unformatted text or cramped 10px padding.',
    ],
    buildStep: 'Define CSS/theme color, spacing, and typography tokens before building screens.',
  },
  {
    id: 'ui-dark-pro',
    label: 'Dark Studio Pro',
    category: 'design',
    summary: 'High-contrast dark interface for dev tools & dashboards.',
    rules: [
      'Use layered dark surfaces (#0a0a0f -> #12121a -> #1a1a26) instead of pure #000000 everywhere.',
      'Use 1px subtle borders (white/10) for structure instead of heavy drop shadows.',
    ],
    antiPatterns: [
      'Never use low-contrast grey-on-grey text that fails WCAG AA.',
    ],
    buildStep: 'Establish surface hierarchy tokens and border/contrast rules.',
  },
  {
    id: 'ui-liquid-glass-video',
    label: 'Liquid Glass & Dynamic Video',
    category: 'design',
    summary: 'Full-bleed rotating video/image backgrounds with 50%-75% transparent liquid-glass cards & Lenis smooth scroll.',
    rules: [
      'Use fixed inset-0 full-bleed background videos/images with pointer-events-none and rotate media on each load via sessionStorage.',
      'Use 50%-75% transparent liquid-glass surfaces (bg-[#0a0a0f]/25 or /50) with subtle 1px borders and inset top highlights instead of heavy opaque boxes.',
      'Keep top navigation centered, transparent, and borderless with uppercase tracked links; pair with Lenis smoothWheel scrolling on window.',
    ],
    antiPatterns: [
      'Never attach Lenis wrapper to a non-scrollable div or put overflow-hidden on scrollable landing pages.',
    ],
    buildStep: 'Wire rotating full-bleed media backgrounds, transparent liquid-glass cards, and Lenis smooth scroll.',
  },
  {
    id: 'ui-3-viewports',
    label: '3-Viewport Responsive (Phone/Tablet/PC)',
    category: 'design',
    summary: 'Every page verified across Mobile (375px), Tablet (768px), and Desktop (1440px) with zero overflow.',
    rules: [
      'Design every layout mobile-first and verify 375px (Phone), 768px (Tablet), and 1440px (PC) breakpoints.',
      'Ensure navigation, touch targets (>=44px), and grids adapt cleanly with zero horizontal overflow.',
    ],
    antiPatterns: [
      'Never ship desktop-only fixed widths or clipped sidebars on mobile/tablet.',
    ],
    buildStep: 'Verify all pages across Phone (375px), Tablet (768px), and Desktop (1440px).',
  },

  // Core Modules
  {
    id: 'mod-auth',
    label: 'Auth & RBAC',
    category: 'module',
    summary: 'Secure sessions, protected routes, role checks.',
    rules: [
      'Enforce authentication and role checks on every server/API endpoint, not just UI routes.',
      'Never store raw tokens or secrets in localStorage if HTTP-only cookies are available.',
    ],
    antiPatterns: [
      'Never hardcode API keys, JWT secrets, or admin bypasses in source code.',
    ],
    buildStep: 'Implement auth middleware/session check before building protected features.',
  },
  {
    id: 'mod-db',
    label: 'Database & Migrations',
    category: 'module',
    summary: 'Typed schema, safe migrations, zero N+1 queries.',
    rules: [
      'Every schema change must have a reversible migration.',
      'Index foreign keys and frequently filtered columns.',
    ],
    antiPatterns: [
      'Never run raw string-concatenated SQL; always use parameterized queries or typed ORM.',
    ],
    buildStep: 'Design normalized schema and run initial migration before writing API routes.',
  },
  {
    id: 'mod-payments',
    label: 'Payments & Licensing',
    category: 'module',
    summary: 'Stripe / Gumroad webhooks, idempotent entitlements.',
    rules: [
      'Verify webhook signatures before granting any entitlement or license.',
      'Make webhook handlers idempotent (safe against duplicate delivery).',
    ],
    antiPatterns: [
      'Never unlock paid features based solely on a client-side redirect URL.',
    ],
    buildStep: 'Wire webhook verification and entitlement table before checkout UI.',
  },
  {
    id: 'mod-ai-llm',
    label: 'AI / LLM Integration',
    category: 'module',
    summary: 'Structured outputs, streaming, rate limits & fallbacks.',
    rules: [
      'Enforce strict JSON/Zod schema validation on all LLM outputs.',
      'Add timeouts, retries, and graceful fallback messages for API failures.',
    ],
    antiPatterns: [
      'Never expose LLM API keys in client-side code.',
    ],
    buildStep: 'Build typed AI service wrapper with schema validation before UI.',
  },

  // Production & QA
  {
    id: 'prod-seo',
    label: 'SEO + GEO + Sitemap',
    category: 'production',
    summary: 'Meta tags, JSON-LD schema, llms.txt, robots.txt.',
    rules: [
      'Every public page needs unique title, meta description, canonical URL, and OpenGraph tags.',
      'Include valid JSON-LD structured data, sitemap.xml, robots.txt, and llms.txt for AI search.',
    ],
    antiPatterns: [
      'Never leave private/admin/dashboard routes indexable; add noindex.',
    ],
    buildStep: 'Add metadata, sitemap, robots.txt, and JSON-LD before launch.',
    conflictsWith: ['stack-rust-egui'],
  },
  {
    id: 'prod-safeguard',
    label: 'Safe-Edit Guardrails',
    category: 'production',
    summary: 'Stops AI from breaking working code on new prompts.',
    rules: [
      'Read the target file and its callers before editing; never rewrite unrelated files.',
      'Make minimal, surgical diffs—preserve existing comments, types, and working behavior.',
      'Run build/typecheck/tests after every change and report exact results.',
    ],
    antiPatterns: [
      'Never delete or refactor working code just to "clean up" unless explicitly asked.',
      'Never claim a build or test passed without running it after the final edit.',
    ],
    buildStep: 'Enforce read-before-edit and post-edit verification on every task.',
  },
  {
    id: 'prod-playwright',
    label: 'Playwright E2E + Visual QA',
    category: 'production',
    summary: 'Automated browser smoke tests & zero console errors.',
    rules: [
      'Verify every critical user flow in a real headless browser.',
      'Fail the gate on any uncaught console error or broken layout.',
    ],
    antiPatterns: [
      'Never ship UI changes without verifying mobile + desktop viewports.',
    ],
    buildStep: 'Run Playwright smoke suite against production build.',
  },
  {
    id: 'prod-deploy',
    label: 'Cloudflare / Vercel Deploy',
    category: 'production',
    summary: 'Zero-downtime edge deploy, env vars & preview URLs.',
    rules: [
      'Verify production build (`npm run build`) locally before pushing.',
      'Keep all secrets in platform environment variables, never in git.',
    ],
    antiPatterns: [
      'Never commit `.env` or production credentials.',
    ],
    buildStep: 'Configure build command, output dir, and environment secrets.',
  },
];

function makeNode(
  id: string,
  templateId: string,
  x: number,
  y: number
): Node<SkillNodeData> {
  const tpl = NODE_CATALOG.find((t) => t.id === templateId)!;
  return {
    id,
    type: 'skillNode',
    position: { x, y },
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
}

export const INITIAL_NODES: Node<SkillNodeData>[] = [
  makeNode('n1', 'proj-saas', 40, 120),
  makeNode('n2', 'stack-nextjs', 320, 40),
  makeNode('n3', 'ui-antislop', 320, 220),
  makeNode('n4', 'mod-auth', 620, 40),
  makeNode('n5', 'prod-safeguard', 620, 220),
];

export const INITIAL_EDGES: Edge[] = [
  { id: 'e1-2', source: 'n1', target: 'n2', animated: true },
  { id: 'e1-3', source: 'n1', target: 'n3', animated: true },
  { id: 'e2-4', source: 'n2', target: 'n4', animated: true },
  { id: 'e3-5', source: 'n3', target: 'n5', animated: true },
];

function buildPipelinePreset(
  steps: { label: string; category: NodeCategory; summary: string; isCheckpoint?: boolean }[]
): { nodes: Node<SkillNodeData>[]; edges: Edge[] } {
  const nodes: Node<SkillNodeData>[] = [];
  const edges: Edge[] = [];
  const cols = 4;

  steps.forEach((step, idx) => {
    const id = `p-${idx + 1}`;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    nodes.push({
      id,
      type: 'skillNode',
      position: { x: 40 + col * 280, y: 40 + row * 170 },
      data: {
        templateId: id,
        label: step.label,
        category: step.category,
        summary: step.summary,
        strictMode: true,
        rules: step.isCheckpoint
          ? [
              'Verify all outputs from the preceding CW Execution node.',
              'Block progression if any regression, warning, or missing requirement is found.',
            ]
          : [
              `Execute ${step.label} with minimal, surgical changes.`,
              'Document decisions before handing off to the ACW Checkpoint.',
            ],
        antiPatterns: [
          step.isCheckpoint
            ? 'Never skip or rubber-stamp a Highstakes Checkpoint.'
            : 'Never proceed to the next phase without passing the paired checkpoint.',
        ],
        buildStep: step.isCheckpoint
          ? `Gate & verify ${step.label}.`
          : `Execute ${step.label}.`,
      },
    });
    if (idx > 0) {
      edges.push({
        id: `pe-${idx}-${idx + 1}`,
        source: `p-${idx}`,
        target: id,
        animated: !step.isCheckpoint,
      });
    }
  });

  return { nodes, edges };
}

const ATELIER_CW = [
  'Purpose & Strategy',
  'Brand & Creative Direction',
  'UX & Information Architecture',
  'Visual Design System',
  'Motion & Interaction',
  'Frontend Engineering',
  'Backend & Data',
  'Infrastructure & Delivery',
  'SEO & Discoverability',
  'Security & Privacy',
  'Quality & Optimization',
  'Analytics & Evolution',
  'RQL Digital Atelier',
];

export const ATELIER_WEBSITE_PRESET = buildPipelinePreset(
  ATELIER_CW.flatMap((name, i) => [
    {
      label: `CW ${i + 1}: ${name}`,
      category: (i < 2 ? 'project' : i < 5 ? 'design' : i < 8 ? 'stack' : 'production') as NodeCategory,
      summary: `CW Execution Node — ${name}`,
    },
    {
      label:
        i === ATELIER_CW.length - 1
          ? 'Node 26: Final Checkpoint: Highstakes (Freeze)'
          : `ACW ${i + 1}: Checkpoint (${name})`,
      category: 'production' as NodeCategory,
      summary: 'ACW Highstakes Checkpoint Gate',
      isCheckpoint: true,
    },
  ])
);

const HEXAGON_CW = [
  'Domain & Spec',
  'Core Architecture',
  'State & Persistence',
  'UI / CLI Surface',
  'Security & Auth',
  'Tests & Benchmarks',
  'Packaging & Installer',
  'Release & Telemetry',
];

export const HEXAGON_SOFTWARE_PRESET = buildPipelinePreset(
  HEXAGON_CW.flatMap((name, i) => [
    {
      label: `HEX CW ${i + 1}: ${name}`,
      category: (i === 0 ? 'project' : i < 3 ? 'stack' : i === 3 ? 'design' : i === 4 ? 'module' : 'production') as NodeCategory,
      summary: `Hexagon Software Execution — ${name}`,
    },
    {
      label:
        i === HEXAGON_CW.length - 1
          ? 'HEX ACW 8: Final Checkpoint: Highstakes (Freeze)'
          : `HEX ACW ${i + 1}: Checkpoint (${name})`,
      category: 'production' as NodeCategory,
      summary: 'Hexagon ACW Highstakes Gate',
      isCheckpoint: true,
    },
  ])
);

const AGENTIC_CW = [
  'Agent Goal & Tools',
  'Prompt & Schema Contracts',
  'Memory & Retrieval (RAG)',
  'Tool-Call Sandboxing',
  'Evals & Benchmarks',
  'Guardrails & Deployment',
];

export const AGENTIC_PIPELINE_PRESET = buildPipelinePreset(
  AGENTIC_CW.flatMap((name, i) => [
    {
      label: `AGENT CW ${i + 1}: ${name}`,
      category: (i === 0 ? 'project' : i < 3 ? 'module' : 'production') as NodeCategory,
      summary: `Agentic AI Execution — ${name}`,
    },
    {
      label:
        i === AGENTIC_CW.length - 1
          ? 'AGENT ACW 6: Final Checkpoint (Freeze)'
          : `AGENT ACW ${i + 1}: Checkpoint (${name})`,
      category: 'production' as NodeCategory,
      summary: 'Agentic ACW Highstakes Gate',
      isCheckpoint: true,
    },
  ])
);

const MOBILE_CW = [
  'App Shell & Navigation',
  'Offline & Local Storage',
  'Responsive Touch UI',
  'Auth & Notifications',
  'Manifest, Icons & PWA',
  'Device QA & Release',
];

export const MOBILE_PIPELINE_PRESET = buildPipelinePreset(
  MOBILE_CW.flatMap((name, i) => [
    {
      label: `MOB CW ${i + 1}: ${name}`,
      category: (i === 0 ? 'project' : i === 2 ? 'design' : i < 4 ? 'module' : 'production') as NodeCategory,
      summary: `Mobile / PWA Execution — ${name}`,
    },
    {
      label:
        i === MOBILE_CW.length - 1
          ? 'MOB ACW 6: Final Checkpoint (Freeze)'
          : `MOB ACW ${i + 1}: Checkpoint (${name})`,
      category: 'production' as NodeCategory,
      summary: 'Mobile ACW Highstakes Gate',
      isCheckpoint: true,
    },
  ])
);

const SECURITY_CW = [
  'Threat Model & Auth',
  'Secrets & Env Hygiene',
  'Input Validation & Injection',
  'Headers, CORS & CSP',
  'Privacy & DPDP / GDPR Consent',
  'Security QA & Release',
];

export const SECURITY_PIPELINE_PRESET = buildPipelinePreset(
  SECURITY_CW.flatMap((name, i) => [
    {
      label: `SEC CW ${i + 1}: ${name}`,
      category: (i === 0 ? 'project' : i < 4 ? 'module' : 'production') as NodeCategory,
      summary: `Security & Compliance Execution — ${name}`,
    },
    {
      label:
        i === SECURITY_CW.length - 1
          ? 'SEC ACW 6: Final Checkpoint (Freeze)'
          : `SEC ACW ${i + 1}: Checkpoint (${name})`,
      category: 'production' as NodeCategory,
      summary: 'Security ACW Highstakes Gate',
      isCheckpoint: true,
    },
  ])
);

const PRESS_CW = [
  'Story Genesis & Book Bible',
  'Character & World Architecture',
  'Chapter Drafting (First -> Raw)',
  'Continuity & Contradiction Mesh',
  'Editorial Voice & Polish',
  'Edition Packaging (Reader/PDF/EPUB)',
];

export const PRESS_PIPELINE_PRESET = buildPipelinePreset(
  PRESS_CW.flatMap((name, i) => [
    {
      label: `PRESS CW ${i + 1}: ${name}`,
      category: (i === 0 ? 'project' : i < 4 ? 'module' : 'production') as NodeCategory,
      summary: `Literary & Publishing Swarm — ${name}`,
    },
    {
      label:
        i === PRESS_CW.length - 1
          ? 'PRESS ACW 6: Final Edition Freeze'
          : `PRESS ACW ${i + 1}: Checkpoint (${name})`,
      category: 'production' as NodeCategory,
      summary: 'Literary ACW Highstakes Gate',
      isCheckpoint: true,
    },
  ])
);
