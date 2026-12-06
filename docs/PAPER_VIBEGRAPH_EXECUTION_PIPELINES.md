# Execution Node Pipelines vs. Prose Rules for Guardrailed Agentic Software & Web Engineering

**Author:** Mohammad Rehan (Rehan Quant Lab, Patna, Bihar, India)  
**Date:** December 2026  
**Companion Corpus:** *Deterministic Compiler and Binary Gates for Guardrailed Agentic Code Generation* (Nov 2026) · `github.com/mohammadrehan1621/vibegraph`

---

## Abstract

AI coding agents routinely generate functional single-turn snippets, yet fail silently across multi-turn full-stack engineering: locking page scroll via misconfigured `Lenis` wrappers, breaking theme contrast on light/dark toggles, shipping >25 MB media assets that fail edge deployment, or hallucinating mismatched frontend-to-backend contracts. While teams increasingly rely on static prose files (`AGENTS.md`, `.cursorrules`, `CLAUDE.md`, `SKILL.md`), prose alone suffers from **context rot**, **order blindness**, and **zero enforcement**. We present **VibeGraph**, an open-source visual execution-node engine (5 pipelines, 78 CW/ACW nodes) paired with **`vibegraph-mcp`**, a stdio Model Context Protocol server that enforces ordered **CW Execution → ACW Highstakes Checkpoint** gates on disk (`tsc`, `vite build`, secret scans, unguarded `JSON.parse()` detection, and PWA/SEO scaffolding).

---

## 1. Introduction: Why Prose Rules Alone Fail

Static instruction files (`AGENTS.md`, `.cursorrules`, `CLAUDE.md`) act as passive documentation:
1. **Context Rot**: As a conversation exceeds 20–30 turns, agents deprioritize rules buried in long markdown files.
2. **Order Blindness**: Prose does not enforce sequence. Agents frequently build UI components *before* locking database schemas (`schema.sql`), Zod contracts, or API routes.
3. **Zero Enforcement**: Nothing physically prevents an agent from skipping `tsc --noEmit`, leaking an API key, or claiming "Done" with broken runtime behavior.

---

## 2. Empirical Silent Failures Observed in Full-Stack Agentic Coding

| Failure Class | Concrete Observed Instance | Root Cause | Deterministic Gate / Fix |
| :--- | :--- | :--- | :--- |
| **1. Scroll-Lock Trap** | `Lenis` bound to `wrapper: scrollWrapperRef` after switching to native window scroll (`App.tsx`) | Smooth-scroll library intercepting wheel events on a non-scrollable flex container | Remove `wrapper` so `Lenis` drives `window` directly; verify `scrollHeight > innerHeight` |
| **2. Edge Asset Limit** | 5 `.mp4` background videos (30.7–95.5 MB) silently rejected by Cloudflare's 25 MB asset cap | Uncompressed media placed in `public/` without size gate | `ffmpeg -crf 24 -movflags +faststart` + Cloudflare R2 (`pub-*.r2.dev`) |
| **3. Theme / Contrast Bleed** | Light-mode toggle painted solid white box over hero video & washed out `text-violet-200` | Dual-theme CSS overrides clashing with dark-first media layers | Single-theme lock + 50%–75% transparent liquid-glass surfaces (`bg-[#0a0a0f]/25`) |
| **4. Duplicate JSX Prop** | `<ReactFlow fitView ... fitView />` breaking `tsc -b` (`TS17001`) | Incremental edit without running compiler gate | `run_gate_check` (`npm run build`) before release freeze |
| **5. Agentic Runtime Crash** | Unguarded `JSON.parse()` on LLM responses & hardcoded `OPENAI_API_KEY` | Missing schema validation & env-var discipline | `audit_agentic_project` scanning `.ts/.py/.rs` on disk |

---

## 3. The VibeGraph Architecture (5 Pipelines, 78 Nodes)

VibeGraph separates **style** (compiled prose: `AGENTS.md`, `.cursorrules`, `CLAUDE.md`, `SKILL.md`) from **enforcement** (ordered **CW Execution → ACW Highstakes Checkpoint** nodes backed by `vibegraph-mcp`):

1. **Website Pipeline — RQL Atelier (26 Nodes)**: Strategy, Brand, UX, Design System, Motion, Frontend, Backend, SEO/GEO (`robots.txt`, `sitemap.xml`, `llms.txt`), Security, and Release Freeze.
2. **Software Pipeline — Hexagon Engine (16 Nodes)**: Domain Spec, Core Architecture, State & Persistence, UI/CLI Surface, Security & Auth, Tests & Benchmarks, Packaging.
3. **AI Agent / RAG Pipeline (12 Nodes)**: Tool Boundaries, Zod Schema Contracts, RAG Retrieval, Tool-Call Sandboxing, Evals, Guardrails (`audit_agentic_project`).
4. **Mobile / PWA Pipeline (12 Nodes)**: App Shell, Offline Storage, Touch UI, Auth & Notifications, `manifest.webmanifest` + `sw.js` (`scaffold_mobile_pwa`).
5. **Security & DPDP Gate (12 Nodes)**: Threat Model, Secrets Hygiene, Input Validation, CSP/HSTS Headers, DPDP/GDPR Consent.

---

## 4. Conclusion

Prose rules (`AGENTS.md`, `SKILL.md`) provide **the map** for coding style and conventions, while an **Execution Node Pipeline + `vibegraph-mcp`** provides **the guardrails**—enforcing strict frontend-to-backend build order and verifying real artifacts on disk before any task is marked complete.
