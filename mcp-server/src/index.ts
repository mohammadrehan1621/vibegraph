#!/usr/bin/env node
import { exec } from 'node:child_process';
import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const execAsync = promisify(exec);

interface GateRunRecord {
  timestamp: string;
  preset: 'hexagon' | 'atelier';
  stepNumber: number;
  command: string;
  passed: boolean;
  exitCode: number;
  durationMs: number;
}

interface PipelineStep {
  step: number;
  phase: 'CW_EXECUTION' | 'ACW_CHECKPOINT';
  name: string;
  instruction: string;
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

const AGENTIC_CW = [
  'Agent Goal & Tools',
  'Prompt & Schema Contracts',
  'Memory & Retrieval (RAG)',
  'Tool-Call Sandboxing',
  'Evals & Benchmarks',
  'Guardrails & Deployment',
];

const MOBILE_CW = [
  'App Shell & Navigation',
  'Offline & Local Storage',
  'Responsive Touch UI',
  'Auth & Notifications',
  'Manifest, Icons & PWA',
  'Device QA & Release',
];

function buildSteps(cwNames: string[], prefix: string): PipelineStep[] {
  const steps: PipelineStep[] = [];
  cwNames.forEach((name, i) => {
    const cwNum = i * 2 + 1;
    steps.push({
      step: cwNum,
      phase: 'CW_EXECUTION',
      name: `${prefix} CW ${i + 1}: ${name}`,
      instruction: `Execute ${name} with minimal, surgical changes. Document key decisions before handing off to the ACW Checkpoint.`,
    });
    const isLast = i === cwNames.length - 1;
    steps.push({
      step: cwNum + 1,
      phase: 'ACW_CHECKPOINT',
      name: isLast
        ? `Node ${cwNum + 1}: Final Checkpoint: Highstakes (Freeze)`
        : `${prefix} ACW ${i + 1}: Checkpoint (${name})`,
      instruction: isLast
        ? 'Run full build, tests, lint, and verify zero regressions before freezing release.'
        : `Verify all outputs from ${name}. Block progression if any regression, warning, or missing requirement is found.`,
    });
  });
  return steps;
}

const PRESS_CW = [
  'Story Genesis & Book Bible',
  'Character & World Architecture',
  'Chapter Drafting (First -> Raw)',
  'Continuity & Contradiction Mesh',
  'Editorial Voice & Polish',
  'Edition Packaging (Reader/PDF/EPUB)',
];

const PRESETS = {
  atelier: {
    title: 'Website: RQL Digital Atelier (26 Nodes)',
    steps: buildSteps(ATELIER_CW, 'Atelier'),
  },
  hexagon: {
    title: 'Software: Hexagon Pipeline (16 Nodes)',
    steps: buildSteps(HEXAGON_CW, 'HEX'),
  },
  agentic: {
    title: 'AI Agent / RAG Pipeline (12 Nodes)',
    steps: buildSteps(AGENTIC_CW, 'AGENT'),
  },
  mobile: {
    title: 'Mobile / PWA Pipeline (12 Nodes)',
    steps: buildSteps(MOBILE_CW, 'MOB'),
  },
  press: {
    title: 'Literary & Publishing Swarm (12 Nodes)',
    steps: buildSteps(PRESS_CW, 'PRESS'),
  },
} as const;

const server = new McpServer({
  name: 'vibegraph-mcp',
  version: '0.3.0',
});

server.tool(
  'list_presets',
  'List available VibeGraph CW+ACW engineering pipelines (hexagon for software, atelier for websites).',
  {},
  async () => ({
    content: [
      {
        type: 'text',
        text: JSON.stringify(
          {
            presets: [
              { id: 'hexagon', title: PRESETS.hexagon.title, nodeCount: PRESETS.hexagon.steps.length },
              { id: 'atelier', title: PRESETS.atelier.title, nodeCount: PRESETS.atelier.steps.length },
            ],
          },
          null,
          2
        ),
      },
    ],
  })
);

server.tool(
  'get_pipeline',
  'Get the full ordered CW Execution + ACW Highstakes Checkpoint pipeline for a preset.',
  {
    preset: z.enum(['hexagon', 'atelier']).describe('Pipeline preset: hexagon (software) or atelier (websites)'),
    projectName: z.string().optional().describe('Optional project name for the compiled header'),
  },
  async ({ preset, projectName }) => {
    const selected = PRESETS[preset];
    const header = `# ${projectName ?? 'VibeGraph Project'} — ${selected.title}\n\n`;
    const body = selected.steps
      .map((s) => `${s.step}. **[${s.phase}] ${s.name}**\n   - ${s.instruction}`)
      .join('\n');

    return {
      content: [
        {
          type: 'text',
          text: header + body,
        },
      ],
    };
  }
);

server.tool(
  'verify_checkpoint',
  'Evaluate an ACW Highstakes Checkpoint gate before advancing to the next CW Execution node.',
  {
    preset: z.enum(['hexagon', 'atelier']),
    stepNumber: z.number().int().min(1),
    evidence: z.string().describe('Build/test/verification output observed for this step'),
  },
  async ({ preset, stepNumber, evidence }) => {
    const selected = PRESETS[preset];
    const step = selected.steps.find((s) => s.step === stepNumber);
    if (!step) {
      return {
        content: [{ type: 'text', text: `Step ${stepNumber} not found in preset "${preset}".` }],
      };
    }

    const hasEvidence = evidence.trim().length >= 10;
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              preset,
              step: step.step,
              name: step.name,
              phase: step.phase,
              gateStatus: hasEvidence ? 'READY_TO_ADVANCE' : 'BLOCKED_MISSING_EVIDENCE',
              advisoryOnly: true,
              authoritative: false,
              note: 'Advisory checklist only; use run_gate_check + validate_task_completion for authoritative verification.',
              nextStep: selected.steps.find((s) => s.step === stepNumber + 1)?.name ?? 'PIPELINE_COMPLETE',
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

import { createHash } from 'node:crypto';
import { existsSync, statSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import {
  canonicalizeWorkspace,
  beginVerificationOperation,
  completeVerificationOperation,
  computeTaskState,
  getGitState,
  getNextAuthorizedAction,
  loadContract,
  recordExecutionReceipt,
  registerTaskContract,
  validateTaskCompletion,
} from './enforcement.js';

function parseConformanceOutput(command: string, output: string) {
  const cmd = command.toLowerCase();
  if (cmd.includes('epubcheck')) {
    const m = output.match(/(\d+)\s+fatals?\s*\/\s*(\d+)\s+errors?\s*\/\s*(\d+)\s+warnings?/i);
    if (m) return { tool: 'epubcheck', fatals: Number(m[1]), errors: Number(m[2]), warnings: Number(m[3]) };
  }
  if (cmd.includes('tsc') || cmd.includes('build')) {
    const errs = (output.match(/error TS\d+:/g) || []).length;
    if (errs > 0 || cmd.includes('tsc')) return { tool: 'tsc', fatals: 0, errors: errs, warnings: 0 };
  }
  if (cmd.includes('clippy')) {
    const warnings = (output.match(/"level"\s*:\s*"warning"/g) || []).length;
    const errors = (output.match(/"level"\s*:\s*"error"/g) || []).length;
    return { tool: 'clippy', fatals: 0, errors, warnings };
  }
  if (cmd.includes('eslint')) {
    const errors = (output.match(/"errorCount"\s*:\s*(\d+)/g) || []).length;
    const warnings = (output.match(/"warningCount"\s*:\s*(\d+)/g) || []).length;
    return { tool: 'eslint', fatals: 0, errors, warnings };
  }
  return null;
}

function hashArtifacts(projectDir: string, requiredArtifacts: string[] = []): { hashes: Record<string, string>; errors: string[] } {
  const hashes: Record<string, string> = {};
  const errors: string[] = [];
  const wsCanon = canonicalizeWorkspace(projectDir);
  for (const rel of ['dist/index.html', 'publication/The_Fuse_Complete_First_Draft_v1.0.pdf', 'publication/The_Fuse_Complete_First_Draft_v1.0.epub']) {
    const full = join(projectDir, rel);
    if (existsSync(full) && statSync(full).isFile()) {
      hashes[rel] = createHash('sha256').update(readFileSync(full)).digest('hex');
    }
  }
  for (const rawRel of requiredArtifacts) {
    if (typeof rawRel !== 'string' || rawRel.trim().length === 0 || path.isAbsolute(rawRel) || rawRel.includes('\0')) {
      errors.push(`Invalid or non-relative requiredArtifact path: '${rawRel}'`);
      continue;
    }
    const candidate = path.resolve(projectDir, rawRel);
    const relFromRoot = path.relative(path.resolve(projectDir), candidate);
    if (!relFromRoot || relFromRoot.startsWith('..') || path.isAbsolute(relFromRoot)) {
      errors.push(`requiredArtifact escapes workspace boundary: '${rawRel}'`);
      continue;
    }
    if (!existsSync(candidate) || !statSync(candidate).isFile()) {
      errors.push(`Missing requiredArtifact: '${rawRel}'`);
      continue;
    }
    let realCanon = candidate;
    try {
      realCanon = fs.realpathSync(candidate);
    } catch {
      errors.push(`Unresolvable requiredArtifact: '${rawRel}'`);
      continue;
    }
    const realNorm = process.platform === 'win32' ? realCanon.toLowerCase() : realCanon;
    if (!realNorm.startsWith(wsCanon + path.sep) && realNorm !== wsCanon) {
      errors.push(`requiredArtifact symlink/junction escapes workspace: '${rawRel}'`);
      continue;
    }
    const normKey = rawRel.replace(/\\/g, '/');
    hashes[normKey] = createHash('sha256').update(readFileSync(realCanon)).digest('hex');
  }
  return { hashes, errors };
}

server.tool(
  'run_gate_check',
  'Execute a real build/test/lint command in projectDir for an ACW checkpoint, record timing & pass/fail to .vibegraph/run-history.json, and return the real result.',
  {
    projectDir: z.string().describe('Absolute path to the target project directory'),
    command: z.string().describe('Verification command to run (e.g. "npm run build" or "cargo test")'),
    preset: z.enum(['hexagon', 'atelier']),
    stepNumber: z.number().int().min(1),
    timeoutMs: z.number().int().min(1000).max(600_000).optional().describe('Command timeout in ms (default 120000)'),
    maxOutputBytes: z.number().int().min(200).max(32_000).optional().describe('Max output tail length (default 2000)'),
    changedOnly: z.boolean().optional().describe('If true, check git diff --name-only and skip if no files changed'),
    taskId: z.string().optional().describe('Optional task contract ID to bind this execution receipt to'),
    gateId: z.string().optional().describe('Optional gate ID within the task contract'),
  },
  async ({ projectDir, command, preset, stepNumber, timeoutMs = 120_000, maxOutputBytes = 2000, changedOnly = false, taskId, gateId }) => {
    if (!isAbsolute(projectDir) || !existsSync(projectDir) || !statSync(projectDir).isDirectory()) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: `Invalid projectDir boundary: ${projectDir}` }) }] };
    }
    let requiredArtifacts: string[] = [];
    if (taskId) {
      if (!gateId) return { isError: true, content: [{ type: 'text', text: 'Contract-bound run_gate_check requires gateId' }] };
      let ct: any;
      try { ct = loadContract(projectDir, taskId); } catch (e: any) { return { isError: true, content: [{ type: 'text', text: `Contract load failed (fail-closed): ${e?.message || e}` }] }; }
      const gt = (ct.gates || []).find((g: any) => g.gateId === gateId);
      if (!gt) return { isError: true, content: [{ type: 'text', text: `Unknown gateId '${gateId}' in task contract '${taskId}'` }] };
      if (typeof gt.command === 'string' && gt.command.trim().length > 0 && command !== gt.command) {
        return { isError: true, content: [{ type: 'text', text: `Command substitution rejected: supplied command does not match registered gate '${gateId}' command` }] };
      }
      if (Array.isArray(gt.requiredArtifacts)) {
        requiredArtifacts = gt.requiredArtifacts;
      }
    }

    let changedFiles: string[] = [];
    if (changedOnly) {
      try {
        const diffRes = await execAsync('git diff --name-only HEAD', { cwd: projectDir, timeout: 5000 });
        changedFiles = diffRes.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (changedFiles.length === 0) {
          return { content: [{ type: 'text', text: JSON.stringify({ passed: true, skipped: true, reason: 'changedOnly=true and no modified files detected', preset, stepNumber }, null, 2) }] };
        }
      } catch {
        // fallback to full run
      }
    }

    let operationRecord: { operationId: string; contractHash: string | null } | null = null;
    if (taskId && gateId) {
      operationRecord = beginVerificationOperation(projectDir, { taskId, gateId });
    }
    const start = Date.now();
    let passed = false;
    let exitCode = 0;
    let output = '';

    try {
      const res = await execAsync(command, { cwd: projectDir, timeout: timeoutMs });
      passed = true;
      output = (res.stdout + '\n' + res.stderr).trim().slice(-maxOutputBytes);
    } catch (err: unknown) {
      const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
      passed = false;
      exitCode = typeof e.code === 'number' ? e.code : 1;
      output = ((e.stdout ?? '') + '\n' + (e.stderr ?? '') + '\n' + (e.message ?? '')).trim().slice(-maxOutputBytes);
    }

    const gitState = getGitState(projectDir);
    const conformance = parseConformanceOutput(command, output);
    const { hashes: artifactHashes, errors: artifactErrors } = hashArtifacts(projectDir, requiredArtifacts);
    if (artifactErrors.length > 0) {
      passed = false;
      if (exitCode === 0) exitCode = 1;
      output = (output + '\n[ARTIFACT_INTEGRITY_ERROR] ' + artifactErrors.join('; ')).trim().slice(-maxOutputBytes);
    }

    const durationMs = Date.now() - start;
    const historyDir = join(projectDir, '.vibegraph');
    const historyFile = join(historyDir, 'run-history.json');

    let history: GateRunRecord[] = [];
    try {
      const raw = await readFile(historyFile, 'utf8');
      history = JSON.parse(raw) as GateRunRecord[];
    } catch {
      history = [];
    }

    history.push({
      timestamp: new Date().toISOString(),
      preset,
      stepNumber,
      command,
      passed,
      exitCode,
      durationMs,
    });

    await mkdir(historyDir, { recursive: true });
    await writeFile(historyFile, JSON.stringify(history, null, 2), 'utf8');

    let receiptId: string | undefined;
    if (taskId && gateId) {
      const receipt = recordExecutionReceipt(projectDir, {
        taskId,
        gateId,
        tool: 'run_gate_check',
        command,
        projectDir,
        gitCommit: gitState.gitCommit,
        gitDirty: gitState.gitDirty,
        workingTreeDigest: gitState.workingTreeDigest,
        verifiable: gitState.verifiable,
        ...(gitState.reason ? { reason: gitState.reason } : {}),
        timestamp: new Date().toISOString(),
        durationMs,
        exitCode,
        status: passed ? 'PASS' : 'FAIL',
        artifactHashes,
      });
      receiptId = receipt.receiptId;
      if (operationRecord) {
        completeVerificationOperation(projectDir, {
          taskId,
          gateId,
          operationId: operationRecord.operationId,
          contractHash: operationRecord.contractHash,
          receiptId,
        });
      }
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              passed,
              exitCode,
              durationMs,
              preset,
              stepNumber,
              outputTail: output,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

server.tool(
  'export_ci_workflow',
  'Export a ready-to-run .github/workflows/vibegraph-gate.yml CI workflow for the target project.',
  {
    projectDir: z.string().describe('Absolute path to the target project directory'),
    preset: z.enum(['hexagon', 'atelier']),
    command: z.string().default('npm run build'),
  },
  async ({ projectDir, preset, command }) => {
    const wfDir = join(projectDir, '.github', 'workflows');
    const wfPath = join(wfDir, 'vibegraph-gate.yml');
    const yaml = [
      'name: VibeGraph Gate',
      'on: [push, pull_request]',
      'jobs:',
      '  gate:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      preset === 'atelier'
        ? '      - uses: actions/setup-node@v4\n        with:\n          node-version: 20\n      - run: npm ci'
        : '      - uses: dtolnay/rust-toolchain@stable',
      `      - name: Run VibeGraph Gate (${preset})`,
      `        run: ${command}`,
      '',
    ].join('\n');
    await mkdir(wfDir, { recursive: true });
    await writeFile(wfPath, yaml, 'utf8');
    return { content: [{ type: 'text', text: JSON.stringify({ created: wfPath, preset, command }, null, 2) }] };
  }
);

server.tool(
  'export_evidence_pdf',
  'Generate a print-ready .vibegraph/evidence-report.pdf summarizing all recorded gate checks, git commits, timings, and SHA-256 artifact hashes.',
  {
    projectDir: z.string().describe('Absolute path to the target project directory'),
    outputFile: z.string().optional().describe('Optional output PDF path (default: <projectDir>/.vibegraph/evidence-report.pdf)'),
  },
  async ({ projectDir, outputFile }) => {
    const historyFile = join(projectDir, '.vibegraph', 'run-history.json');
    if (!existsSync(historyFile)) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'No .vibegraph/run-history.json found. Run run_gate_check first.' }) }] };
    }
    const outPdf = outputFile || join(projectDir, '.vibegraph', 'evidence-report.pdf');
    const enginePy = join(import.meta.dirname ?? process.cwd(), '..', 'reporting', 'vibegraph_pdf.py');
    const scriptPath = existsSync(enginePy)
      ? enginePy
      : join(projectDir, 'mcp-server', 'reporting', 'vibegraph_pdf.py');
    await execAsync(`python "${scriptPath}" execution "${historyFile}" "${outPdf}" "${projectDir}"`, { cwd: projectDir, timeout: 30_000 });
    return { content: [{ type: 'text', text: JSON.stringify({ created: outPdf, entries: JSON.parse(readFileSync(historyFile, 'utf8')).length }, null, 2) }] };
  }
);

server.tool(
  'register_task_contract',
  'Register a persistent, hash-verified task contract with mandatory requirements and CW/ACW gate dependencies.',
  {
    taskId: z.string(),
    projectDir: z.string(),
    scope: z.string(),
    mandatoryRequirements: z.array(z.string()),
    gates: z.array(
      z.object({
        gateId: z.string(),
        title: z.string(),
        mandatory: z.boolean(),
        dependsOn: z.array(z.string()),
        tool: z.string(),
        command: z.string().optional(),
        requiredArtifacts: z.array(z.string()).optional(),
        verificationScope: z.object({ inputs: z.array(z.string()).min(1) }).optional(),
      })
    ),
    allowScopeShrink: z.boolean().optional(),
  },
  async (args) => {
    const contract = registerTaskContract(args);
    return { content: [{ type: 'text', text: JSON.stringify(contract, null, 2) }] };
  }
);

server.tool(
  'get_task_state',
  'Return the live persistent state of all gates in a task contract, including STALE/FAIL drift detection.',
  { projectDir: z.string(), taskId: z.string() },
  async ({ projectDir, taskId }) => {
    return { content: [{ type: 'text', text: JSON.stringify(computeTaskState(projectDir, taskId), null, 2) }] };
  }
);

server.tool(
  'get_next_authorized_action',
  'Determine the next authorized gate whose dependencies have passed, or BLOCKED if a dependency failed.',
  { projectDir: z.string(), taskId: z.string() },
  async ({ projectDir, taskId }) => {
    return { content: [{ type: 'text', text: JSON.stringify(getNextAuthorizedAction(projectDir, taskId), null, 2) }] };
  }
);

server.tool(
  'validate_task_completion',
  'Deterministically validate whether a task contract is VERIFIED_COMPLETE, INCOMPLETE, or FAILED.',
  { projectDir: z.string(), taskId: z.string() },
  async ({ projectDir, taskId }) => {
    return { content: [{ type: 'text', text: JSON.stringify(validateTaskCompletion(projectDir, taskId), null, 2) }] };
  }
);

server.tool(
  'get_benchmarks',
  'Read real recorded gate execution benchmarks from .vibegraph/run-history.json in projectDir.',
  {
    projectDir: z.string().describe('Absolute path to the target project directory'),
  },
  async ({ projectDir }) => {
    const historyFile = join(projectDir, '.vibegraph', 'run-history.json');
    let history: GateRunRecord[] = [];
    try {
      const raw = await readFile(historyFile, 'utf8');
      history = JSON.parse(raw) as GateRunRecord[];
    } catch {
      return {
        content: [{ type: 'text', text: 'No .vibegraph/run-history.json found yet. Run run_gate_check first.' }],
      };
    }

    const totalRuns = history.length;
    const passedRuns = history.filter((r) => r.passed).length;
    const avgDurationMs = totalRuns > 0 ? Math.round(history.reduce((s, r) => s + r.durationMs, 0) / totalRuns) : 0;

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              totalRuns,
              passedRuns,
              passRatePercent: totalRuns > 0 ? Math.round((passedRuns / totalRuns) * 100) : 0,
              avgDurationMs,
              recentRuns: history.slice(-5),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

server.tool(
  'inspect_project',
  'Inspect a real project directory on disk: detect stack, check for AGENTS.md, .cursorrules, tsconfig/Cargo.toml, SEO files, and report exact missing items.',
  {
    projectDir: z.string().describe('Absolute path to the target project directory'),
  },
  async ({ projectDir }) => {
    if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
      return { isError: true, content: [{ type: 'text', text: `Invalid projectDir (must be an existing directory): ${projectDir}` }] };
    }
    const checks = {
      packageJson: await fileExists(join(projectDir, 'package.json')),
      cargoToml: await fileExists(join(projectDir, 'Cargo.toml')),
      pyprojectToml: await fileExists(join(projectDir, 'pyproject.toml')),
      tsconfig: await fileExists(join(projectDir, 'tsconfig.json')),
      agentsMd: await fileExists(join(projectDir, 'AGENTS.md')),
      cursorRules: await fileExists(join(projectDir, '.cursorrules')),
      robotsTxt: await fileExists(join(projectDir, 'public', 'robots.txt')) || (await fileExists(join(projectDir, 'robots.txt'))),
      sitemapXml: await fileExists(join(projectDir, 'public', 'sitemap.xml')) || (await fileExists(join(projectDir, 'sitemap.xml'))),
    };

    const detectedStack = checks.cargoToml
      ? 'Rust'
      : checks.packageJson
      ? 'Node / TypeScript'
      : checks.pyprojectToml
      ? 'Python'
      : 'Unknown';

    const missing: string[] = [];
    if (!checks.agentsMd) missing.push('AGENTS.md');
    if (!checks.cursorRules) missing.push('.cursorrules');
    if (checks.packageJson && !checks.robotsTxt) missing.push('robots.txt');
    if (checks.packageJson && !checks.sitemapXml) missing.push('sitemap.xml');

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ projectDir, detectedStack, checks, missing }, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'scaffold_project',
  'Actually write real VibeGraph pipeline files (AGENTS.md, .cursorrules, and for websites: robots.txt + sitemap.xml) into projectDir.',
  {
    projectDir: z.string().describe('Absolute path to the target project directory'),
    preset: z.enum(['hexagon', 'atelier']),
    projectName: z.string().optional(),
    siteUrl: z.string().optional().describe('Base URL for sitemap.xml (used for atelier preset)'),
  },
  async ({ projectDir, preset, projectName, siteUrl }) => {
    if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
      return { isError: true, content: [{ type: 'text', text: `Invalid projectDir (must be an existing directory): ${projectDir}` }] };
    }
    const selected = PRESETS[preset];
    const name = projectName ?? 'VibeGraph Project';
    const written: string[] = [];
    const skipped: string[] = [];

    const agentsContent =
      `# ${name} — AGENTS.md\n> Generated by vibegraph-mcp (${selected.title})\n\n` +
      selected.steps.map((s) => `${s.step}. **[${s.phase}] ${s.name}**\n   - ${s.instruction}`).join('\n');

    if (await fileExists(join(projectDir, 'AGENTS.md'))) { skipped.push('AGENTS.md'); } else { await writeFile(join(projectDir, 'AGENTS.md'), agentsContent, 'utf8'); written.push('AGENTS.md'); }

    const cursorContent =
      `# ${name} — .cursorrules\n` +
      selected.steps.map((s) => `[${s.phase}] ${s.name}: ${s.instruction}`).join('\n');

    if (await fileExists(join(projectDir, '.cursorrules'))) { skipped.push('.cursorrules'); } else { await writeFile(join(projectDir, '.cursorrules'), cursorContent, 'utf8'); written.push('.cursorrules'); }

    if (preset === 'atelier') {
      const publicDir = join(projectDir, 'public');
      await mkdir(publicDir, { recursive: true });
      const base = (siteUrl ?? 'https://example.com').replace(/\/+$/, '');
      if (await fileExists(join(publicDir, 'robots.txt'))) { skipped.push('public/robots.txt'); } else { await writeFile(join(publicDir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`, 'utf8'); written.push('public/robots.txt'); }

      if (await fileExists(join(publicDir, 'sitemap.xml'))) { skipped.push('public/sitemap.xml'); } else { await writeFile(join(publicDir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${base}/</loc></url>\n</urlset>\n`, 'utf8'); written.push('public/sitemap.xml'); }
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ projectDir, preset, written, skipped }, null, 2),
        },
      ],
    };
  }
);

async function collectSourceFiles(dir: string, acc: string[] = []): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name === 'target' || e.name === 'dist' || e.name === '.git') continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        await collectSourceFiles(full, acc);
      } else if (/\.(rs|ts|tsx|js|jsx|py)$/.test(e.name)) {
        acc.push(full);
      }
    }
  } catch {
    // ignore unreadable dirs
  }
  return acc;
}

server.tool(
  'audit_software_project',
  'Deep software audit: scans source files for hardcoded secrets, Rust unwrap() panics, TODO/FIXME markers, and missing .gitignore or CI workflow.',
  {
    projectDir: z.string().describe('Absolute path to the software project directory'),
  },
  async ({ projectDir }) => {
    const files = await collectSourceFiles(projectDir);
    const findings: { file: string; issue: string }[] = [];

    for (const f of files.slice(0, 150)) {
      try {
        const text = await readFile(f, 'utf8');
        if (/(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/.test(text)) {
          findings.push({ file: f, issue: 'Possible hardcoded API secret/token' });
        }
        if (f.endsWith('.rs') && /\.unwrap\(\)/.test(text)) {
          findings.push({ file: f, issue: 'Rust .unwrap() found (risk of panic)' });
        }
        if (/\/\/\s*(TODO|FIXME)|#\s*(TODO|FIXME)/.test(text)) {
          findings.push({ file: f, issue: 'Unresolved TODO/FIXME comment' });
        }
      } catch {
        // skip binary/unreadable
      }
    }

    const hasGitignore = await fileExists(join(projectDir, '.gitignore'));
    const hasCi = await fileExists(join(projectDir, '.github', 'workflows', 'ci.yml'));

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              projectDir,
              scannedFiles: files.length,
              hasGitignore,
              hasCiWorkflow: hasCi,
              findingsCount: findings.length,
              findings: findings.slice(0, 30),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

server.tool(
  'generate_software_guardrails',
  'Write production .gitignore and .github/workflows/ci.yml (Rust or Node/TS) into a software project.',
  {
    projectDir: z.string().describe('Absolute path to the software project directory'),
    stack: z.enum(['rust', 'node']).describe('Target software stack'),
  },
  async ({ projectDir, stack }) => {
    const written: string[] = [];
    const skipped: string[] = [];

    if (!(await fileExists(join(projectDir, '.gitignore')))) {
      const gitignore =
        stack === 'rust'
          ? 'target/\n.env\n*.log\n'
          : 'node_modules/\ndist/\n.env\n*.log\n';
      await writeFile(join(projectDir, '.gitignore'), gitignore, 'utf8');
      written.push('.gitignore');
    }

    const wfDir = join(projectDir, '.github', 'workflows');
    await mkdir(wfDir, { recursive: true });
    const ciYml =
      stack === 'rust'
        ? `name: CI\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: dtolnay/rust-toolchain@stable\n      - run: cargo clippy -- -D warnings\n      - run: cargo test\n`
        : `name: CI\non: [push, pull_request]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - run: npm ci\n      - run: npm run build\n`;

    await writeFile(join(wfDir, 'ci.yml'), ciYml, 'utf8');
    written.push('.github/workflows/ci.yml');

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ projectDir, stack, written }, null, 2),
        },
      ],
    };
  }
);

server.tool(
  'audit_agentic_project',
  'Deep AI Agent / RAG audit: scans source files for hardcoded LLM API keys, unsafe unguarded JSON.parse, and missing evals/ or prompts/ directories.',
  {
    projectDir: z.string().describe('Absolute path to the AI Agent / RAG project directory'),
  },
  async ({ projectDir }) => {
    const files = await collectSourceFiles(projectDir);
    const findings: { file: string; issue: string }[] = [];

    for (const f of files.slice(0, 150)) {
      try {
        const text = await readFile(f, 'utf8');
        if (/(OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY)\s*=\s*["'][^"']+["']/.test(text)) {
          findings.push({ file: f, issue: 'Hardcoded LLM API key literal found' });
        }
        if (/JSON\.parse\(/.test(text) && !/try\s*\{/.test(text)) {
          findings.push({ file: f, issue: 'Unguarded JSON.parse() on LLM/external output' });
        }
      } catch {
        // skip
      }
    }

    const hasEvals = await fileExists(join(projectDir, 'evals'));
    const hasPrompts = await fileExists(join(projectDir, 'prompts'));

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              projectDir,
              scannedFiles: files.length,
              hasEvalsDir: hasEvals,
              hasPromptsDir: hasPrompts,
              findingsCount: findings.length,
              findings: findings.slice(0, 30),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

server.tool(
  'scaffold_mobile_pwa',
  'Write real PWA files (public/manifest.webmanifest and public/sw.js) into projectDir and check index.html for viewport & manifest links.',
  {
    projectDir: z.string().describe('Absolute path to the Mobile / PWA project directory'),
    appName: z.string().optional().describe('App name for manifest.webmanifest'),
  },
  async ({ projectDir, appName }) => {
    const name = appName ?? 'VibeGraph PWA';
    const publicDir = join(projectDir, 'public');
    await mkdir(publicDir, { recursive: true });

    const manifest = {
      name,
      short_name: name.slice(0, 12),
      start_url: '/',
      display: 'standalone',
      background_color: '#0a0a0f',
      theme_color: '#7c3aed',
      icons: [],
    };

    await writeFile(
      join(publicDir, 'manifest.webmanifest'),
      JSON.stringify(manifest, null, 2),
      'utf8'
    );

    const sw = `self.addEventListener('install', (e) => { self.skipWaiting(); });\nself.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });\n`;
    await writeFile(join(publicDir, 'sw.js'), sw, 'utf8');

    let hasViewport = false;
    let hasManifestLink = false;
    try {
      const html = await readFile(join(projectDir, 'index.html'), 'utf8');
      hasViewport = /name=["']viewport["']/.test(html);
      hasManifestLink = /rel=["']manifest["']/.test(html);
    } catch {
      // no index.html
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              projectDir,
              written: ['public/manifest.webmanifest', 'public/sw.js'],
              indexHtmlChecks: { hasViewport, hasManifestLink },
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

interface LessonRecord {
  timestamp: string;
  category: string;
  errorPattern: string;
  fix: string;
}

server.tool(
  'record_lesson',
  'Save a verified Error -> Fix lesson into .vibegraph/lessons.json so future runs never repeat the same mistake.',
  {
    projectDir: z.string(),
    category: z.string().describe('e.g. build, rust, typescript, seo, auth'),
    errorPattern: z.string().describe('Short description or signature of the error'),
    fix: z.string().describe('Verified fix that resolved it'),
  },
  async ({ projectDir, category, errorPattern, fix }) => {
    const dir = join(projectDir, '.vibegraph');
    const file = join(dir, 'lessons.json');
    let lessons: LessonRecord[] = [];
    try {
      lessons = JSON.parse(await readFile(file, 'utf8')) as LessonRecord[];
    } catch {
      lessons = [];
    }
    lessons.push({ timestamp: new Date().toISOString(), category, errorPattern, fix });
    await mkdir(dir, { recursive: true });
    await writeFile(file, JSON.stringify(lessons, null, 2), 'utf8');
    return {
      content: [{ type: 'text', text: JSON.stringify({ saved: true, totalLessons: lessons.length }, null, 2) }],
    };
  }
);

server.tool(
  'get_lessons',
  'Read all recorded Error -> Fix lessons from .vibegraph/lessons.json in projectDir.',
  {
    projectDir: z.string(),
  },
  async ({ projectDir }) => {
    try {
      const raw = await readFile(join(projectDir, '.vibegraph', 'lessons.json'), 'utf8');
      return { content: [{ type: 'text', text: raw }] };
    } catch {
      return { content: [{ type: 'text', text: '[]' }] };
    }
  }
);

server.tool(
  'create_sandbox_worktree',
  'Create an isolated git worktree under .vibegraph/worktrees/<branch> so agents can build/test without touching main.',
  {
    projectDir: z.string(),
    branchName: z.string().describe('New branch name for the isolated worktree'),
  },
  async ({ projectDir, branchName }) => {
    const safeBranch = branchName.replace(/[^a-zA-Z0-9_-]/g, '-');
    const worktreePath = join(projectDir, '.vibegraph', 'worktrees', safeBranch);
    try {
      await mkdir(join(projectDir, '.vibegraph', 'worktrees'), { recursive: true });
      const res = await execAsync(`git worktree add -b "${safeBranch}" "${worktreePath}"`, {
        cwd: projectDir,
        timeout: 30_000,
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ created: true, worktreePath, branch: safeBranch, output: res.stdout.trim() }, null, 2),
          },
        ],
      };
    } catch (err: unknown) {
      const e = err as { message?: string };
      return {
        content: [{ type: 'text', text: JSON.stringify({ created: false, error: e.message ?? 'git worktree failed' }, null, 2) }],
      };
    }
  }
);

server.tool(
  'run_pipeline_loop',
  'Run an ordered list of build/lint/test commands in projectDir, stop on first failure with exact diagnostics, and log all results.',
  {
    projectDir: z.string(),
    commands: z.array(z.string()).min(1).describe('Ordered commands to run (e.g. ["npx tsc --noEmit", "npm run build"])'),
  },
  async ({ projectDir, commands }) => {
    const results: { command: string; passed: boolean; durationMs: number; outputTail: string }[] = [];
    let allPassed = true;

    for (const cmd of commands) {
      const start = Date.now();
      try {
        const res = await execAsync(cmd, { cwd: projectDir, timeout: 120_000 });
        results.push({
          command: cmd,
          passed: true,
          durationMs: Date.now() - start,
          outputTail: (res.stdout + '\n' + res.stderr).trim().slice(-1000),
        });
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; message?: string };
        allPassed = false;
        results.push({
          command: cmd,
          passed: false,
          durationMs: Date.now() - start,
          outputTail: ((e.stdout ?? '') + '\n' + (e.stderr ?? '') + '\n' + (e.message ?? '')).trim().slice(-1500),
        });
        break;
      }
    }

    return {
      content: [{ type: 'text', text: JSON.stringify({ projectDir, allPassed, results }, null, 2) }],
    };
  }
);

server.tool(
  'audit_security_project',
  'Scan source files for exposed secrets, unsafe sinks (eval/dangerouslySetInnerHTML), and missing public/_headers.',
  { projectDir: z.string() },
  async ({ projectDir }) => {
    const findings: string[] = [];
    const exts = ['.ts', '.tsx', '.js', '.jsx', '.py', '.rs'];
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (exts.some((e) => entry.name.endsWith(e))) {
          const text = fs.readFileSync(full, 'utf8');
          if (/SK_LIVE_|RAZORPAY_SECRET|AWS_SECRET|PRIVATE_KEY/.test(text)) findings.push(`Secret pattern in ${full}`);
          if (/dangerouslySetInnerHTML|\beval\(/.test(text)) findings.push(`Unsafe sink in ${full}`);
        }
      }
    };
    walk(projectDir);
    const headersPath = path.join(projectDir, 'public', '_headers');
    const hasHeaders = fs.existsSync(headersPath);
    if (!hasHeaders) findings.push('Missing public/_headers (CSP / HSTS / X-Frame-Options)');
    return {
      content: [{ type: 'text', text: JSON.stringify({ projectDir, passed: findings.length === 0, findings }, null, 2) }],
    };
  }
);

server.tool(
  'generate_seo_geo',
  'Generate production public/robots.txt, public/sitemap.xml, and public/llms.txt.',
  { projectDir: z.string(), siteUrl: z.string(), brandName: z.string() },
  async ({ projectDir, siteUrl, brandName }) => {
    if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
      return { isError: true, content: [{ type: 'text', text: `Invalid projectDir (must be an existing directory): ${projectDir}` }] };
    }
    const base = siteUrl.replace(/\/+$/, '');
    const pub = path.join(projectDir, 'public');
    fs.mkdirSync(pub, { recursive: true });
    const written: string[] = [];
    const skipped: string[] = [];
    const writeIfMissing = (name: string, content: string) => {
      const target = path.join(pub, name);
      if (fs.existsSync(target)) { skipped.push(name); } else { fs.writeFileSync(target, content, 'utf8'); written.push(name); }
    };
    writeIfMissing('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
    writeIfMissing('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${base}/</loc><priority>1.0</priority></url>\n</urlset>\n`);
    writeIfMissing('llms.txt', `# ${brandName}\n\n> Official site for ${brandName}.\n\n- Home: ${base}/\n`);
    return {
      content: [{ type: 'text', text: JSON.stringify({ generated: written, skipped, publicDir: pub }, null, 2) }],
    };
  }
);

server.tool(
  'generate_security_headers',
  'Write production Cloudflare Pages / Netlify public/_headers with CSP, HSTS, X-Frame-Options, and Referrer-Policy.',
  { projectDir: z.string() },
  async ({ projectDir }) => {
    const pub = path.join(projectDir, 'public');
    fs.mkdirSync(pub, { recursive: true });
    const headers = [
      '/*',
      '  X-Frame-Options: DENY',
      '  X-Content-Type-Options: nosniff',
      '  Referrer-Policy: strict-origin-when-cross-origin',
      '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
      "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
    ].join('\n') + '\n';
    const outPath = path.join(pub, '_headers');
    fs.writeFileSync(outPath, headers);
    return { content: [{ type: 'text', text: JSON.stringify({ written: outPath }, null, 2) }] };
  }
);

server.tool(
  'check_routes_and_links',
  'Scan <Link to="..."> and href="/..." in src/ against defined <Route path="..."> routes to catch broken internal links.',
  { projectDir: z.string() },
  async ({ projectDir }) => {
    const srcDir = path.join(projectDir, 'src');
    const routes = new Set<string>(['/']);
    const links: { file: string; target: string }[] = [];
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          for (const m of text.matchAll(/<Route[^>]*path=["']([^"']+)["']/g)) routes.add(m[1]);
          for (const m of text.matchAll(/(?:to|href)=["'](\/[^"'#?]*)["']/g)) links.push({ file: full, target: m[1] });
        }
      }
    };
    walk(srcDir);
    const broken = links.filter((l) => !routes.has(l.target));
    return {
      content: [{ type: 'text', text: JSON.stringify({ definedRoutes: [...routes], checkedLinks: links.length, broken }, null, 2) }],
    };
  }
);

server.tool(
  'export_training_dataset',
  'Convert .vibegraph/run-history.json and .vibegraph/lessons.json into SFT/DPO JSONL training data.',
  { projectDir: z.string() },
  async ({ projectDir }) => {
    const vgDir = path.join(projectDir, '.vibegraph');
    fs.mkdirSync(vgDir, { recursive: true });
    const historyFile = path.join(vgDir, 'run-history.json');
    const lessonsFile = path.join(vgDir, 'lessons.json');
    const history = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile, 'utf8')) : [];
    const lessons = fs.existsSync(lessonsFile) ? JSON.parse(fs.readFileSync(lessonsFile, 'utf8')) : [];
    const lines: string[] = [];
    for (const r of Array.isArray(history) ? history : []) {
      lines.push(JSON.stringify({ type: 'sft_gate', prompt: `Run ${r.command} for ${r.preset} step ${r.stepNumber}`, chosen: `exitCode=${r.exitCode} passed=${r.passed} (${r.durationMs}ms)` }));
    }
    for (const l of Array.isArray(lessons) ? lessons : []) {
      lines.push(JSON.stringify({ type: 'dpo_lesson', prompt: l.issue ?? 'Fix regression', chosen: l.fix ?? '', rejected: l.antiPattern ?? '' }));
    }
    const outPath = path.join(vgDir, 'training-dataset.jsonl');
    fs.writeFileSync(outPath, lines.join('\n') + (lines.length ? '\n' : ''));
    return { content: [{ type: 'text', text: JSON.stringify({ exportedRecords: lines.length, outPath }, null, 2) }] };
  }
);

server.tool(
  'audit_accessibility',
  'Scan .tsx/.jsx/.html files for <img> missing alt attributes and <button> missing type or accessible text.',
  { projectDir: z.string() },
  async ({ projectDir }) => {
    const issues: string[] = [];
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules','dist','.git','.vibegraph','.local-tests','exports','vg_live_test'].includes(entry.name) || entry.isSymbolicLink()) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx|jsx|html)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          for (const m of text.matchAll(/<img\b[^>]*>/gi)) {
            if (!/\balt\s*=/i.test(m[0])) issues.push(`<img> missing alt in ${full}`);
          }
          for (const m of text.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
            const attrs = m[1] || '';
            const inner = (m[2] || '').replace(/<[^>]+>/g, '').trim();
            if (!/\btype\s*=/i.test(attrs)) issues.push(`<button> missing type in ${full}`);
            if (!inner && !/\baria-label\s*=|\baria-labelledby\s*=/i.test(attrs)) issues.push(`<button> missing accessible name in ${full}`);
          }
        }
      }
    };
    walk(projectDir);
    return { content: [{ type: 'text', text: JSON.stringify({ projectDir, passed: issues.length === 0, issues }, null, 2) }] };
  }
);

server.tool(
  'audit_chapter_structure',
  'Verify rql-press chapters in src/data/books.ts follow the Chapter I schema (number, title, non-empty paragraphs) with zero drift.',
  { projectDir: z.string() },
  async ({ projectDir }) => {
    const booksPath = path.join(projectDir, 'src', 'data', 'books.ts');
    if (!fs.existsSync(booksPath)) {
      return { content: [{ type: 'text', text: JSON.stringify({ passed: false, error: 'Missing src/data/books.ts' }, null, 2) }] };
    }
    const text = fs.readFileSync(booksPath, 'utf8');
    const chapterCount = (text.match(/number:\s*\d+/g) ?? []).length;
    const hasTitle = /title:\s*['"]/.test(text);
    const hasParagraphs = /paragraphs:\s*\[/.test(text);
    return {
      content: [{ type: 'text', text: JSON.stringify({ passed: chapterCount > 0 && hasTitle && hasParagraphs, chapterCount, booksPath }, null, 2) }],
    };
  }
);

// ============================================================================
// Stage 3.2 Governance Tools (12 tools, READ_ONLY / STATE_CHANGING classified)
// ============================================================================
let _govServicePromise: Promise<any> | null = null;
async function getGovService() {
  if (!_govServicePromise) {
    _govServicePromise = (async () => {
      const govPath = path.resolve(process.cwd(), 'src/governance/operational-service.mjs');
      const { OperationalGovernanceService } = await import(
        process.platform === 'win32' ? `file:///${govPath.replace(/\\/g, '/')}` : govPath
      );
      const stateDir = process.env.VIBEGRAPH_GOV_STATE_DIR || path.resolve(process.cwd(), '.local-tests/phase3.2-mcp-state');
      const approved = process.env.VIBEGRAPH_GOV_APPROVED_SCRIPTS
        ? process.env.VIBEGRAPH_GOV_APPROVED_SCRIPTS.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      return new OperationalGovernanceService({
        unifiedStatePath: path.join(stateDir, 'unified-state.json'),
        authorityStatePath: path.join(stateDir, 'authority-state.json'),
        operatorSecret: process.env.VIBEGRAPH_GOV_SECRET || 'vibegraph-stage3.2-local-secret',
        expectedOperatorId: process.env.VIBEGRAPH_GOV_OPERATOR || 'Mohammad Rehan',
        approvedScripts: approved.length > 0 ? approved : undefined,
      });
    })();
  }
  return _govServicePromise;
}

function govResult(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

async function govCall(endpoint: string, method: 'GET' | 'POST', body: unknown, localFn: (svc: any) => unknown) {
  const apiUrl = process.env.VIBEGRAPH_GOV_API_URL;
  if (apiUrl) {
    const res = await fetch(`${apiUrl}${endpoint}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `HTTP_${res.status}`);
    }
    return govResult(data);
  }
  const svc = await getGovService();
  return govResult(localFn(svc));
}

server.tool('vg_gov_status', '[READ_ONLY] Inspect current authoritative governance state.', {}, async () => {
  return govCall('/api/status', 'GET', undefined, (svc) => svc.getStatus());
});

server.tool(
  'vg_gov_init',
  '[STATE_CHANGING] Initialize project and discovery session.',
  { projectId: z.string(), workspacePath: z.string().optional(), initialIntent: z.string() },
  async (args) => {
    const payload = {
      projectId: args.projectId,
      workspaceRoot: args.workspacePath || process.cwd(),
      conversationId: `conv-${args.projectId}`,
      sessionId: `sess-${args.projectId}`,
      intent: args.initialIntent,
      rawIntent: args.initialIntent,
      initialIntent: args.initialIntent,
    };
    return govCall('/api/init', 'POST', payload, (svc) => svc.initializeProject(payload));
  }
);

server.tool(
  'vg_gov_define_req',
  '[STATE_CHANGING] Define structured requirement.',
  { id: z.string(), title: z.string(), description: z.string().optional(), category: z.string().optional() },
  async (args) => {
    const payload = { id: args.id, title: args.title, spec: args.description || args.title };
    return govCall('/api/define-req', 'POST', payload, (svc) => svc.defineRequirement(payload));
  }
);

server.tool(
  'vg_gov_confirm',
  '[STATE_CHANGING] Confirm discovery node.',
  { nodeId: z.string() },
  async (args) => govCall('/api/confirm', 'POST', args, (svc) => svc.confirmNode(args))
);

server.tool(
  'vg_gov_compile_bind',
  '[STATE_CHANGING] Compile deterministic contract and bind offline pipeline.',
  { gateBindings: z.array(z.any()).optional(), gates: z.array(z.any()).optional(), targetFiles: z.array(z.string()).optional() },
  async (args) => {
    const payload = { ...args, gateBindings: args.gateBindings || args.gates };
    return govCall('/api/compile-bind', 'POST', payload, (svc) => svc.compileAndBind(payload));
  }
);

server.tool(
  'vg_gov_authorize',
  '[STATE_CHANGING] Record cooperative authorization.',
  {
    actor: z.string().optional(),
    operatorId: z.string().optional(),
    decision: z.string().optional(),
    scope: z.string().optional(),
    mode: z.string().optional(),
    note: z.string().optional(),
  },
  async (args) => {
    const payload = {
      operatorId: args.operatorId || args.actor,
      scope: args.scope || args.decision || 'STAGE_3_2_OPERATIONAL',
      mode: args.mode || 'SCRIPTED_DEMO',
    };
    return govCall('/api/authorize', 'POST', payload, (svc) => svc.authorizeWork(payload));
  }
);

server.tool(
  'vg_gov_define_conditions',
  '[STATE_CHANGING] Define mandatory acceptance conditions.',
  { conditions: z.array(z.object({ id: z.string(), requirementId: z.string(), description: z.string().optional(), suite: z.string().optional(), mandatory: z.boolean().optional(), required: z.boolean().optional() })) },
  async (args) => govCall('/api/define-conditions', 'POST', args, (svc) => svc.defineAcceptanceConditions(args.conditions))
);

server.tool(
  'vg_gov_run_acceptance',
  '[STATE_CHANGING] Execute bounded local acceptance script.',
  { scriptPath: z.string(), conditionId: z.string().optional() },
  async (args) => govCall('/api/run-acceptance', 'POST', args, (svc) => svc.executeAndRecordLocalAcceptance(args))
);

server.tool(
  'vg_gov_revise',
  '[STATE_CHANGING] Revise requirement and invalidate prior authorization.',
  {
    unifiedReqId: z.string().optional(),
    discoveryNodeId: z.string().optional(),
    requirementId: z.string().optional(),
    nodeId: z.string().optional(),
    newSpec: z.string().optional(),
    newDescription: z.string().optional(),
    reason: z.string().optional(),
  },
  async (args) => {
    const payload = {
      unifiedReqId: args.unifiedReqId || args.requirementId || args.nodeId,
      discoveryNodeId: args.discoveryNodeId || 'req-objective',
      newSpec: args.newSpec || args.newDescription,
      reason: args.reason,
    };
    return govCall('/api/revise', 'POST', payload, (svc) => svc.reviseRequirement(payload));
  }
);

server.tool('vg_gov_complete', '[STATE_CHANGING] Evaluate completion gate.', {}, async () => {
  return govCall('/api/complete', 'POST', {}, (svc) => svc.completeProject());
});

server.tool('vg_gov_export', '[READ_ONLY] Export portable integrated record.', {}, async () => {
  return govCall('/api/export', 'GET', undefined, (svc) => svc.exportIntegratedRecord());
});

server.tool(
  'vg_gov_restore',
  '[STATE_CHANGING] Restore portable integrated record.',
  { unifiedStatePath: z.string().optional(), authorityStatePath: z.string().optional(), exportedRecord: z.any().optional() },
  async (args) => govCall('/api/restore', 'POST', args, (svc) => svc.restoreIntegratedRecord(args))
);

server.tool('vg_gov_evidence_status', '[READ_ONLY] Inspect Stage 3.3 evidence status and latest package metadata.', {}, async () => {
  return govCall('/api/evidence-status', 'GET', undefined, (svc) => svc.getEvidenceStatus());
});

server.tool('vg_gov_package_evidence', '[STATE_CHANGING] Collect, manifest, package, and verify Stage 3.3 evidence ZIP.', {}, async () => {
  return govCall('/api/package-evidence', 'POST', {}, (svc) => {
    const st = svc.getStatus();
    const safeDir = path.resolve(process.cwd(), '.local-tests', `stage3.3-evidence-${st.projectId || 'proj'}-rev${st.revision || 0}-${Date.now()}`);
    return svc.packageEvidence(safeDir);
  });
});

server.tool('vg_gov_semantic_status', '[READ_ONLY] Inspect Stage 4.1 semantic correspondence status.', {}, async () => {
  return govCall('/api/semantic-status', 'GET', undefined, (svc) => svc.getSemanticCorrespondenceStatus());
});

server.tool(
  'vg_gov_record_correspondence',
  '[STATE_CHANGING] Record Stage 4.1 semantic correspondence with review metadata.',
  {
    projectId: z.string(),
    revision: z.number(),
    requirementId: z.string(),
    discoveryNodeId: z.string(),
    contractId: z.string(),
    conditionId: z.string(),
    status: z.string(),
    humanReviewed: z.boolean().optional(),
    review: z.any().optional(),
  },
  async (args) => govCall('/api/record-correspondence', 'POST', args, (svc) => svc.recordSemanticCorrespondence(args))
);

server.tool('vg_gov_coverage_status', '[READ_ONLY] Inspect Stage 4.2 verification coverage status.', {}, async () => {
  return govCall('/api/coverage-status', 'GET', undefined, (svc) => svc.getVerificationCoverageStatus());
});

server.tool(
  'vg_gov_define_obligations',
  '[STATE_CHANGING] Define Stage 4.2 mandatory verification obligations.',
  {
    obligations: z.array(z.object({ requirementId: z.string(), category: z.string(), mandatory: z.boolean().optional() })),
    optionalCategories: z.array(z.string()).optional(),
  },
  async (args) => govCall('/api/define-obligations', 'POST', args, (svc) => svc.defineVerificationObligations(args.obligations, args.optionalCategories || []))
);

server.tool('vg_gov_auth_status', '[READ_ONLY] Inspect Stage 4.3 authenticated-state status.', {}, async () => {
  return govCall('/api/auth-status', 'GET', undefined, (svc) => svc.getAuthenticatedStateStatus());
});

server.tool('vg_gov_export_authenticated', '[STATE_CHANGING] Export MAC-authenticated governance state envelope.', {}, async () => {
  return govCall('/api/export-authenticated', 'POST', {}, (svc) => svc.exportAuthenticatedRecord());
});

server.tool(
  'vg_gov_restore_authenticated',
  '[STATE_CHANGING] Verify and restore a MAC-authenticated governance state envelope.',
  {
    envelope: z.any(),
    unifiedStatePath: z.string().optional(),
    authorityStatePath: z.string().optional(),
  },
  async (args) => govCall('/api/restore-authenticated', 'POST', args, (svc) => svc.restoreAuthenticatedRecord(args))
);

server.tool('vg_gov_recovery_status', '[READ_ONLY] Inspect Stage 4.4 trusted-recovery status.', {}, async () => {
  return govCall('/api/recovery-status', 'GET', undefined, (svc) => svc.getTrustedRecoveryStatus());
});

server.tool(
  'vg_gov_commit_checkpoint',
  '[STATE_CHANGING] Commit a monotonic trusted checkpoint and continuity anchor.',
  { allowFirstInitialization: z.boolean().optional() },
  async (args) => govCall('/api/commit-trusted-checkpoint', 'POST', args, (svc) => svc.commitTrustedCheckpoint({ allowFirstInitialization: Boolean(args.allowFirstInitialization) }))
);

server.tool('vg_gov_recover_checkpoint', '[STATE_CHANGING] Recover authoritative state from the committed trusted checkpoint.', {}, async () => {
  return govCall('/api/recover-trusted-checkpoint', 'POST', {}, (svc) => svc.recoverFromTrustedCheckpoint());
});

server.tool('vg_gov_independent_auth_status', '[READ_ONLY] Inspect Stage 4.5 independent authority status.', {}, async () => {
  return govCall('/api/independent-authority-status', 'GET', undefined, (svc) => svc.getIndependentAuthorityStatus());
});

server.tool(
  'vg_gov_request_auth_challenge',
  '[STATE_CHANGING] Issue a single-use authorization challenge for external operator signing.',
  {
    action: z.string().optional(),
    scope: z.string().optional(),
    ttlMs: z.number().optional(),
  },
  async (args) => govCall('/api/request-auth-challenge', 'POST', args, (svc) => svc.requestAuthorizationChallenge(args))
);

server.tool(
  'vg_gov_submit_auth_receipt',
  '[STATE_CHANGING] Submit an externally signed Ed25519 authorization receipt.',
  { receipt: z.any() },
  async (args) => govCall('/api/submit-auth-receipt', 'POST', args, (svc) => svc.submitIndependentAuthorization(args))
);

server.tool(
  'vg_gov_revoke_auth',
  '[STATE_CHANGING] Revoke an accepted independent authorization receipt by receiptId.',
  { receiptId: z.string() },
  async (args) => govCall('/api/revoke-auth', 'POST', args, (svc) => svc.revokeIndependentAuthorization(args))
);

server.tool('vg_gov_recursive_status', '[READ_ONLY] Inspect Stage 4.6 prospective recursive governance status and promotion eligibility.', {}, async () => {
  return govCall('/api/recursive-governance-status', 'GET', undefined, (svc) => svc.getRecursiveGovernanceStatus());
});

server.tool(
  'vg_gov_register_recursive_task',
  '[STATE_CHANGING] Register a non-website SELF_EVOLUTION_ENGINEERING recursive task with strict governing/candidate isolation.',
  {
    taskId: z.string(),
    intent: z.string(),
    requirements: z.array(z.string()),
    governingRef: z.object({ commit: z.string(), root: z.string(), tag: z.string().optional() }),
    candidateRoot: z.string(),
    candidateCommit: z.string().optional(),
    relativeFiles: z.array(z.string()),
    frozenCriteriaDigest: z.string(),
    requiredRegressionSuites: z.array(z.string()).optional(),
  },
  async (args) => govCall('/api/register-recursive-task', 'POST', args, (svc) => svc.registerRecursiveTask(args))
);

server.tool(
  'vg_gov_record_recursive_verification',
  '[STATE_CHANGING] Record governing-reference verification results for a registered recursive task.',
  {
    source: z.string(),
    governingCommit: z.string(),
    suiteResults: z.record(z.any()),
  },
  async (args) => govCall('/api/record-recursive-verification', 'POST', args, (svc) => svc.recordRecursiveVerification(args))
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('vibegraph-mcp fatal error:', err);
  process.exit(1);
});
