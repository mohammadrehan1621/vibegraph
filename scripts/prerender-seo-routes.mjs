import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')
const indexPath = path.join(distDir, 'index.html')
if (!fs.existsSync(indexPath)) process.exit(1)
const baseHtml = fs.readFileSync(indexPath, 'utf8')

const ROUTES = [
  {
    "path": "/",
    "title": "Vibegraph — Sovereign AI Pipeline & MCP Telemetry",
    "description": "Deterministic AI engineering pipelines, real-time build gate benchmarks, and vibegraph-mcp server for Antigravity, Cursor, and Claude Code.",
    "priority": "1.00",
    "changefreq": "weekly"
  }
]
const PRIVATE_ROUTES = []
const ORIGIN = "https://vibegraph.rehanquantlab.com"

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

for (const r of ROUTES) {
  const clean = r.path.replace(/^\/+|\/+$/g, '')
  if (!clean) continue
  const fullUrl = `${ORIGIN}/${clean}`
  const bc = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: "Vibegraph — Sovereign AI Pipeline & MCP Telemetry", item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: r.title, item: fullUrl },
    ],
  }
  const html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(r.title)} | ${esc("Vibegraph — Sovereign AI Pipeline & MCP Telemetry")}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${esc(r.description)}" />`)
    .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${fullUrl}" />`)
    .replace('</head>', `  <script type="application/ld+json">${JSON.stringify(bc)}</script>\n  </head>`)
  const dir = path.join(distDir, clean)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8')
}

for (const priv of PRIVATE_ROUTES) {
  const clean = priv.replace(/^\/+|\/+$/g, '')
  if (!clean || clean.includes('*')) continue
  const noindexHtml = baseHtml
    .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, '<meta name="robots" content="noindex, nofollow" />')
  const dir = path.join(distDir, clean)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), noindexHtml, 'utf8')
}
