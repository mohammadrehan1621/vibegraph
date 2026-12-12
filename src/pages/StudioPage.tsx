import { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Copy,
  CreditCard,
  Download,
  FileJson,
  Globe,
  HardDrive,
  Info,
  Layout,
  Pencil,
  RotateCcw,
  Server,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  answerNode,
  assessNecessity,
  compileEngineeringPrompt,
  decomposeIntent,
  importProjectJson,
  recalibrateOnChange,
  rejectNode,
  type CompiledEngineeringPrompt,
  type IntentGraph,
  type IntentNode,
  type NecessityAssessment,
} from '../engine/intentCompiler';

type StudioStage = 'initial' | 'question' | 'review' | 'compile';

const STORAGE_KEY = 'vibegraph_intent_studio_v01';
const META_STORAGE_KEY = 'vibegraph_intent_studio_meta_v01';

interface PersistedMeta {
  stage: StudioStage;
  stepIndex: number;
  compiledPrompt: CompiledEngineeringPrompt | null;
  compiledStale: boolean;
}

interface VisualOptionMeta {
  value: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

interface FriendlyQuestionMeta {
  question: string;
  helper: string;
  shortLabel: string;
  options: VisualOptionMeta[];
}

const QUESTION_COPY: Record<string, FriendlyQuestionMeta> = {
  'q-site-type': {
    shortLabel: 'Website type',
    question: 'What kind of website do you need?',
    helper: 'Choose the closest fit so Intent Studio can check the right security and hosting rules.',
    options: [
      {
        value: 'portfolio',
        title: 'Portfolio',
        description: 'Showcase your work, projects, personal bio, or resume.',
        icon: Layout,
      },
      {
        value: 'business',
        title: 'Business website',
        description: 'Present a company, agency, services, or SaaS landing page.',
        icon: Briefcase,
      },
      {
        value: 'e-commerce',
        title: 'Online store',
        description: 'Sell products with a catalog, cart, and customer checkout.',
        icon: ShoppingBag,
      },
    ],
  },
  'q-auth-payments': {
    shortLabel: 'Accounts & payments',
    question: 'Do you need accounts or online payments?',
    helper: 'Online stores require both user sign-in and payment protection.',
    options: [
      {
        value: 'None (static)',
        title: 'No accounts or payments',
        description: 'Public website only — no login or checkout flows needed.',
        icon: Globe,
      },
      {
        value: 'OAuth2 only',
        title: 'Member sign-in only',
        description: 'Secure customer or team accounts without taking payments.',
        icon: UserCheck,
      },
      {
        value: 'PCI-DSS / Stripe Checkout + OAuth2',
        title: 'Accounts & online payments',
        description: 'Protected checkout and billing (Stripe / PCI-DSS) with sign-in.',
        icon: CreditCard,
      },
    ],
  },
  'q-hosting': {
    shortLabel: 'Hosting',
    question: 'Where would you like to host your website?',
    helper: 'Optional — choose your preferred deployment environment or skip for now.',
    options: [
      {
        value: 'Cloudflare Pages / Static Edge',
        title: 'Cloudflare Edge',
        description: 'Fast static delivery and global edge caching.',
        icon: Cloud,
      },
      {
        value: 'Node.js Container',
        title: 'Node.js Server / Container',
        description: 'Dedicated application server for custom runtime workloads.',
        icon: Server,
      },
      {
        value: 'Self-hosted',
        title: 'Self-hosted',
        description: 'Run on your own servers or private infrastructure.',
        icon: HardDrive,
      },
    ],
  },
};

function getFriendlyChoiceTitle(node: IntentNode): string {
  if (node.unsupportedDomain) return 'Outside supported website rules';
  if (node.status === 'REJECTED') return 'Skipped for now';
  if (node.customAnswer && node.status !== 'CONFIRMED') {
    return `Custom note (unresolved): "${node.customAnswer}"`;
  }
  const meta = QUESTION_COPY[node.nodeId];
  const opt = meta?.options.find((o) => o.value === node.value);
  if (opt) {
    if (node.status === 'STALE') return `${opt.title} (needs reconfirmation)`;
    if (node.status !== 'CONFIRMED') return `${opt.title} (suggested — unconfirmed)`;
    return opt.title;
  }
  if (!node.value) return 'Not decided yet';
  return node.value;
}

function getFriendlyBlockingExplanation(necessity: NecessityAssessment, graph: IntentGraph): string {
  const hasUnsupported = graph.nodes.some((n) => n.unsupportedDomain && n.blocking);
  if (hasUnsupported && necessity.blockingOpen.includes('q-domain-expert')) {
    return 'Your intention falls outside the supported website domains (portfolio, business site, or online store). Edit your intention above to target a supported website, or export the project JSON for expert review.';
  }
  switch (necessity.classification) {
    case 'ENGINEERING_READY':
      return 'All required choices and rules line up cleanly. You are ready to compile your engineering prompt.';
    case 'BLOCKED_CONTRADICTION':
      return 'Online stores require accounts and online payment protection. Please update "Accounts & payments" to "Accounts & online payments" or change your website type.';
    case 'BLOCKED_EMPTY_GRAPH':
      return 'No requirements were found yet. Start by describing what you want to build.';
    case 'BLOCKED_MISSING_DEPENDENCY':
      return `This project references a missing prerequisite (${necessity.stoppingReason.replace('UNKNOWN_DEP:', '')}). Review or re-import a valid project file.`;
    case 'BLOCKED_DEPENDENCY_CYCLE':
      return 'A circular dependency was detected in the project structure and must be resolved before compiling.';
    case 'BLOCKED_UNRESOLVED_REQUIREMENTS':
    default: {
      const names = necessity.blockingOpen.map((id) => QUESTION_COPY[id]?.shortLabel || id);
      return names.length > 0
        ? `Please confirm or review before compiling: ${names.join(', ')}.`
        : 'Some required answers still need confirmation.';
    }
  }
}

function loadSavedProject(): {
  graph: IntentGraph | null;
  meta: PersistedMeta | null;
  corruptedNotice: string | null;
} {
  let rawGraph: string | null = null;
  try {
    rawGraph = localStorage.getItem(STORAGE_KEY);
  } catch {
    return {
      graph: null,
      meta: null,
      corruptedNotice: 'Local browser storage is unavailable; session changes stay in memory.',
    };
  }

  if (!rawGraph) return { graph: null, meta: null, corruptedNotice: null };

  try {
    let validated = importProjectJson(rawGraph);
    let reconciledSaved = false;
    // Reconcile any stale pre-fix project that retained q-domain-expert on a supported website rawIntent
    if (validated.rawIntent && validated.nodes.some((n) => n.unsupportedDomain)) {
      try {
        const freshCheck = decomposeIntent(validated.rawIntent);
        if (!freshCheck.nodes.some((n) => n.unsupportedDomain)) {
          validated = {
            ...freshCheck,
            history: [
              ...(validated.history || []),
              { action: 'RECONCILE_SAVED_STATE', rawIntent: validated.rawIntent, at: new Date().toISOString() },
            ],
          };
          reconciledSaved = true;
        }
      } catch {
        // leave validated intact if rawIntent fails decomposeIntent
      }
    }
    const qCount = Math.max(1, validated.nodes.filter((n) => n.nodeId !== 'req-objective').length);
    let parsedMeta: PersistedMeta | null = null;
    try {
      const rawMeta = localStorage.getItem(META_STORAGE_KEY);
      if (rawMeta) {
        const candidate = JSON.parse(rawMeta) as Partial<PersistedMeta>;
        const allowedStages: StudioStage[] = ['initial', 'question', 'review', 'compile'];
        if (candidate && typeof candidate === 'object' && allowedStages.includes(candidate.stage as StudioStage)) {
          parsedMeta = {
            stage: reconciledSaved ? 'question' : (candidate.stage as StudioStage),
            stepIndex: reconciledSaved
              ? 0
              : typeof candidate.stepIndex === 'number' && candidate.stepIndex >= 0
                ? Math.min(candidate.stepIndex, qCount - 1)
                : 0,
            compiledPrompt: reconciledSaved ? null : (candidate.compiledPrompt ?? null),
            compiledStale: reconciledSaved ? false : Boolean(candidate.compiledStale),
          };
        }
      }
    } catch {
      parsedMeta = null;
    }
    return { graph: validated, meta: parsedMeta, corruptedNotice: null };
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(META_STORAGE_KEY);
    } catch {
      // ignore storage cleanup errors
    }
    return {
      graph: null,
      meta: null,
      corruptedNotice: 'Previously saved local project data was corrupted and has been safely cleared.',
    };
  }
}

export function StudioPage() {
  const initialSaved = useMemo(() => loadSavedProject(), []);

  const [graph, setGraph] = useState<IntentGraph | null>(initialSaved.graph);
  const [stage, setStage] = useState<StudioStage>(
    initialSaved.graph
      ? initialSaved.meta?.stage && initialSaved.meta.stage !== 'initial'
        ? initialSaved.meta.stage
        : 'question'
      : 'initial'
  );
  const [stepIndex, setStepIndex] = useState<number>(initialSaved.meta?.stepIndex ?? 0);

  const [intentInput, setIntentInput] = useState<string>(initialSaved.graph?.rawIntent ?? '');
  const [intentionError, setIntentionError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [recalibrationNotice, setRecalibrationNotice] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialSaved.corruptedNotice);

  const [showCapabilities, setShowCapabilities] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const [customModeByNode, setCustomModeByNode] = useState<Record<string, boolean>>({});
  const [customDraftByNode, setCustomDraftByNode] = useState<Record<string, string>>({});

  const [editingObjective, setEditingObjective] = useState(false);
  const [objectiveDraft, setObjectiveDraft] = useState('');

  const [compiledPrompt, setCompiledPrompt] = useState<CompiledEngineeringPrompt | null>(
    initialSaved.meta?.compiledPrompt ?? null
  );
  const [compiledStale, setCompiledStale] = useState<boolean>(
    initialSaved.meta?.compiledStale ?? false
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const persistState = (
    nextGraph: IntentGraph | null,
    nextStage: StudioStage,
    nextStepIndex: number,
    nextCompiled: CompiledEngineeringPrompt | null,
    nextStale: boolean
  ) => {
    try {
      if (!nextGraph) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(META_STORAGE_KEY);
        return;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextGraph));
      const meta: PersistedMeta = {
        stage: nextStage,
        stepIndex: nextStepIndex,
        compiledPrompt: nextCompiled,
        compiledStale: nextStale,
      };
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
    } catch {
      setStorageNotice('Unable to save project locally (browser storage restriction).');
    }
  };

  useEffect(() => {
    if (graph) {
      persistState(graph, stage, stepIndex, compiledPrompt, compiledStale);
    }
  }, [graph, stage, stepIndex, compiledPrompt, compiledStale]);

  const necessity: NecessityAssessment | null = useMemo(() => {
    if (!graph) return null;
    return assessNecessity(graph);
  }, [graph]);

  const questionNodes = useMemo(
    () => (graph ? graph.nodes.filter((n) => n.nodeId !== 'req-objective') : []),
    [graph]
  );

  const unsupportedBoundaryNode = useMemo(
    () => questionNodes.find((n) => Boolean(n.unsupportedDomain)) ?? null,
    [questionNodes]
  );
  const hasUnsupportedBoundary = Boolean(unsupportedBoundaryNode);
  const safeStepIndex = Math.min(stepIndex, Math.max(0, questionNodes.length - 1));
  const currentQuestionNode: IntentNode | null = hasUnsupportedBoundary
    ? unsupportedBoundaryNode
    : (questionNodes[safeStepIndex] ?? null);
  const totalWizardSteps = hasUnsupportedBoundary ? 1 : questionNodes.length + 1;

  const handleBeginDiscovery = (e?: React.FormEvent) => {
    e?.preventDefault();
    setIntentionError(null);
    setActionError(null);
    setRecalibrationNotice(null);
    setCustomModeByNode({});
    setCustomDraftByNode({});

    try {
      const decomposed = decomposeIntent(intentInput);
      const qNodes = decomposed.nodes.filter((n) => n.nodeId !== 'req-objective');
      const unsupportedIdx = qNodes.findIndex((n) => n.unsupportedDomain);
      const nextStep = unsupportedIdx >= 0 ? unsupportedIdx : 0;
      setGraph(decomposed);
      setCompiledPrompt(null);
      setCompiledStale(false);
      setStepIndex(nextStep);
      setStage('question');
      persistState(decomposed, 'question', nextStep, null, false);
    } catch (err) {
      setIntentionError(
        err instanceof Error ? err.message : 'Please describe what you want to build before beginning discovery.'
      );
    }
  };

  const applyGraphMutation = (
    mutatedGraph: IntentGraph,
    staleNodes: string[] = [],
    changedLabel?: string
  ) => {
    const nextStale = compiledPrompt ? true : compiledStale;
    setGraph(mutatedGraph);
    setCompiledStale(nextStale);
    setActionError(null);
    if (staleNodes.length > 0) {
      const names = staleNodes.map((id) => QUESTION_COPY[id]?.shortLabel || id).join(', ');
      setRecalibrationNotice(
        `${changedLabel ? `You updated ${changedLabel}. ` : ''}Please review affected choices: ${names}.`
      );
    } else {
      setRecalibrationNotice(null);
    }
  };

  const handleSelectOption = (node: IntentNode, valueToApply: string) => {
    if (!graph) return;
    setActionError(null);
    setCustomModeByNode((prev) => ({ ...prev, [node.nodeId]: false }));

    try {
      const cloned: IntentGraph = structuredClone(graph);
      const target = cloned.nodes.find((n) => n.nodeId === node.nodeId);
      const wasConfirmed = target?.status === 'CONFIRMED';
      if (target && 'customAnswer' in target) {
        delete target.customAnswer;
      }

      if (wasConfirmed && target?.value !== valueToApply.trim()) {
        const { graph: updated, staleNodes } = recalibrateOnChange(cloned, node.nodeId, valueToApply);
        applyGraphMutation(updated, staleNodes, QUESTION_COPY[node.nodeId]?.shortLabel || node.nodeId);
      } else {
        const updated = answerNode(cloned, node.nodeId, valueToApply);
        applyGraphMutation(updated);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to apply selection.');
    }
  };

  const handleSaveCustomAnswer = (node: IntentNode) => {
    if (!graph) return;
    const note = (customDraftByNode[node.nodeId] ?? '').trim();
    if (!note) {
      setActionError('Please describe your custom requirement before saving, or choose one of the options above.');
      return;
    }
    setActionError(null);
    const cloned: IntentGraph = structuredClone(graph);
    const target = cloned.nodes.find((n) => n.nodeId === node.nodeId);
    if (!target) return;

    target.customAnswer = note;
    // Custom answers outside predefined options must never bypass deterministic confirmation
    if (target.status === 'CONFIRMED') {
      target.status = 'UNRESOLVED';
      target.value = null;
    }
    cloned.history.push({
      action: 'CUSTOM_NOTE',
      nodeId: node.nodeId,
      value: note,
      at: new Date().toISOString(),
    });
    applyGraphMutation(cloned);
  };

  const handleNotSureYet = (node: IntentNode) => {
    if (!graph) return;
    setActionError(null);
    setCustomModeByNode((prev) => ({ ...prev, [node.nodeId]: false }));
    const cloned: IntentGraph = structuredClone(graph);
    const target = cloned.nodes.find((n) => n.nodeId === node.nodeId);
    if (target) {
      target.status = 'UNRESOLVED';
      if (!target.options?.length) target.value = null;
      cloned.history.push({ action: 'DEFER', nodeId: node.nodeId, at: new Date().toISOString() });
    }
    applyGraphMutation(cloned);
  };

  const handleSkipOptional = (node: IntentNode) => {
    if (!graph || node.blocking) return;
    setActionError(null);
    setCustomModeByNode((prev) => ({ ...prev, [node.nodeId]: false }));
    try {
      const cloned: IntentGraph = structuredClone(graph);
      const updated = rejectNode(cloned, node.nodeId);
      applyGraphMutation(updated);
      if (safeStepIndex < questionNodes.length - 1) {
        setStepIndex(safeStepIndex + 1);
      } else {
        setStage('review');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to skip requirement.');
    }
  };

  const handleSaveObjectiveEdit = () => {
    if (!graph) return;
    setActionError(null);
    try {
      const wasUnsupported = graph.nodes.some((n) => Boolean(n.unsupportedDomain));
      const freshCheck = decomposeIntent(objectiveDraft);
      const nextIsUnsupported = freshCheck.nodes.some((n) => Boolean(n.unsupportedDomain));

      if (wasUnsupported && !nextIsUnsupported) {
        const reconciled: IntentGraph = {
          ...freshCheck,
          history: [
            ...(graph.history || []),
            ...freshCheck.history,
            {
              action: 'RECALIBRATE',
              trigger: 'req-objective',
              reconciledFromUnsupported: true,
              at: new Date().toISOString(),
            },
          ],
        };
        setGraph(reconciled);
        setCompiledPrompt(null);
        setCompiledStale(false);
        setIntentInput(reconciled.rawIntent);
        setEditingObjective(false);
        setCustomModeByNode({});
        setCustomDraftByNode({});
        setStepIndex(0);
        setStage('question');
        setRecalibrationNotice(
          'Rebuilt discovery for your website intention. Confirm what kind of website you need below.'
        );
        return;
      }

      const cloned: IntentGraph = structuredClone(graph);
      const { graph: updated, staleNodes } = recalibrateOnChange(cloned, 'req-objective', objectiveDraft);
      const qNodes = updated.nodes.filter((n) => n.nodeId !== 'req-objective');
      const unsupportedIdx = qNodes.findIndex((n) => n.unsupportedDomain);
      const nextStep = unsupportedIdx >= 0 ? unsupportedIdx : 0;
      setStepIndex(nextStep);
      setStage('question');
      setIntentInput(updated.rawIntent);
      setEditingObjective(false);
      applyGraphMutation(updated, staleNodes, 'your intention');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Intention must be non-empty.');
    }
  };

  const handleCompilePrompt = () => {
    if (!graph) return;
    setActionError(null);
    const result = compileEngineeringPrompt(graph);
    setCompiledPrompt(result);
    setCompiledStale(false);
    setStage('compile');
  };

  const handleCopyPrompt = async () => {
    if (!compiledPrompt || compiledStale) return;
    try {
      await navigator.clipboard.writeText(compiledPrompt.markdown);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setActionError('Clipboard access was denied. You can copy directly from the specification text.');
    }
  };

  const handleExportJson = () => {
    if (!graph) return;
    const payload = JSON.stringify(graph, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'vibegraph-intent-project.json';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = () => {
    setImportError(null);
    try {
      const imported = importProjectJson(importJsonText);
      setGraph(imported);
      setIntentInput(imported.rawIntent);
      setCompiledPrompt(null);
      setCompiledStale(false);
      setRecalibrationNotice(null);
      setActionError(null);
      setStepIndex(0);
      setStage('review');
      setShowImportModal(false);
      setImportJsonText('');
      persistState(imported, 'review', 0, null, false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid project JSON.');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportJsonText(reader.result);
        setImportError(null);
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleResetProject = () => {
    setGraph(null);
    setCompiledPrompt(null);
    setCompiledStale(false);
    setIntentInput('');
    setIntentionError(null);
    setActionError(null);
    setRecalibrationNotice(null);
    setEditingObjective(false);
    setCustomModeByNode({});
    setCustomDraftByNode({});
    setStepIndex(0);
    setStage('initial');
    persistState(null, 'initial', 0, null, false);
  };

  const goBackStep = () => {
    if (stage === 'compile') {
      setStage('review');
    } else if (stage === 'review') {
      setStepIndex(Math.max(0, questionNodes.length - 1));
      setStage('question');
    } else if (stage === 'question') {
      if (safeStepIndex > 0) {
        setStepIndex(safeStepIndex - 1);
      } else {
        setStage('initial');
      }
    }
  };

  const goForwardStep = () => {
    if (stage === 'question') {
      if (safeStepIndex < questionNodes.length - 1) {
        setStepIndex(safeStepIndex + 1);
      } else {
        setStage('review');
      }
    } else if (stage === 'review' && necessity?.engineeringReady) {
      handleCompilePrompt();
    }
  };

  return (
    <section
      aria-label="Intent Studio"
      className="relative isolate flex min-h-[calc(100vh-3.5rem)] w-full flex-col justify-between overflow-x-clip text-[#0F172A]"
    >
      {/* Full-viewport photographic sky & white clouds background */}
      <img
        src="/studio/sky-hero.webp"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full select-none object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#0c2d5c]/15 via-transparent to-white/25"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pt-3 pb-6 sm:px-6 sm:pt-5">
        {storageNotice && (
          <div
            role="status"
            className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-white/60 bg-white/45 px-4 py-2.5 text-xs font-medium text-[#0F172A] backdrop-blur-md"
          >
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" />
              <span>{storageNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setStorageNotice(null)}
              aria-label="Dismiss storage notice"
              className="rounded p-0.5 text-slate-700 hover:bg-white/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* STAGE 1 — SIMPLIFIED INITIAL EXPERIENCE */}
        {stage === 'initial' && (
          <div className="flex flex-1 flex-col items-center justify-center py-4 sm:py-8">
            <div className="w-full text-center">
              <p className="font-mono text-[11px] font-semibold tracking-[0.26em] text-[#0F172A] uppercase drop-shadow-[0_1px_12px_rgba(255,255,255,0.9)]">
                From Intent to Evidence.
              </p>
              <h1 className="mt-2.5 font-serif text-4xl font-semibold tracking-tight text-[#0F172A] drop-shadow-[0_2px_20px_rgba(255,255,255,0.85)] sm:text-6xl">
                Intent Studio
              </h1>
            </div>

            <form
              onSubmit={handleBeginDiscovery}
              className="mt-7 w-full max-w-2xl rounded-2xl border border-white/50 bg-white/25 p-5 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.28)] backdrop-blur-md sm:p-7"
            >
              <label
                htmlFor="intent-input"
                className="block font-serif text-xl font-medium text-[#0F172A] sm:text-2xl"
              >
                What do you want to build?
              </label>

              <textarea
                id="intent-input"
                rows={3}
                value={intentInput}
                onChange={(e) => {
                  setIntentInput(e.target.value);
                  if (intentionError) setIntentionError(null);
                }}
                placeholder="Describe your intention in your own words..."
                className="mt-3.5 w-full resize-none rounded-xl border border-white/60 bg-white/30 px-4 py-3 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#0F172A]/60 backdrop-blur-sm focus:border-[#1E3A8A]/70 focus:bg-white/55 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:text-base"
              />

              {intentionError && (
                <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {intentionError}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setImportError(null);
                      setShowImportModal(true);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#0F172A]/80 underline decoration-[#0F172A]/35 underline-offset-4 transition-colors hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    Import project
                  </button>

                  {graph && (
                    <button
                      type="button"
                      onClick={() => setStage('question')}
                      className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#1E3A8A] underline decoration-[#1E3A8A]/45 underline-offset-4 hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                    >
                      Resume saved
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-sm transition-colors hover:bg-[#1E3A8A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                >
                  Begin discovery
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>

            {/* Discreet Public Alpha capability-information disclosure */}
            <div className="mt-4 w-full max-w-2xl text-center">
              <button
                type="button"
                aria-expanded={showCapabilities}
                onClick={() => setShowCapabilities((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[#0F172A]/85 transition-colors hover:bg-white/25 hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
              >
                <span>Public Alpha v0.1.2 · About capabilities</span>
                <Info className="h-3.5 w-3.5 text-[#1E3A8A]" />
              </button>

              {showCapabilities && (
                <div className="mt-2.5 rounded-xl border border-white/50 bg-white/30 px-5 py-3.5 text-left text-xs leading-relaxed text-[#0F172A] backdrop-blur-md">
                  <p className="font-semibold text-[#0F172A]">
                    Rule-based website discovery · Local-first · Public Alpha v0.1.2
                  </p>
                  <p className="mt-1 text-[#0F172A]/85">
                    Runs deterministically inside your browser and saves locally to your device.
                    Live AI reasoning, autonomous external research, and cloud persistence are not
                    enabled in Public Alpha.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STAGES 2–4 — GUIDED VISUAL DISCOVERY / REVIEW / COMPILE */}
        {stage !== 'initial' && graph && necessity && (
          <div className="flex flex-1 flex-col gap-4">
            {/* Compact Top Context Strip — clean breathing room below transparent navbar */}
            <div className="rounded-2xl border border-white/50 bg-white/25 px-5 py-4 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-[#1E3A8A] uppercase">
                  {hasUnsupportedBoundary && stage === 'question'
                    ? 'Capability boundary · Unsupported domain'
                    : stage === 'question'
                      ? `Step ${safeStepIndex + 1} of ${totalWizardSteps} · ${
                          QUESTION_COPY[currentQuestionNode?.nodeId || '']?.shortLabel || 'Discovery'
                        }`
                      : stage === 'review'
                        ? hasUnsupportedBoundary
                          ? 'Review · Capability boundary active'
                          : `Step ${totalWizardSteps} of ${totalWizardSteps} · Review your choices`
                        : 'Compiled engineering specification'}
                </span>

                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#0F172A]/85">
                  <button
                    type="button"
                    onClick={() => {
                      setObjectiveDraft(graph.rawIntent);
                      setEditingObjective((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 underline decoration-[#0F172A]/30 underline-offset-4 hover:text-[#0F172A]"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit intention
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportError(null);
                      setShowImportModal(true);
                    }}
                    className="underline decoration-[#0F172A]/30 underline-offset-4 hover:text-[#0F172A]"
                  >
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProject}
                    className="inline-flex items-center gap-1 text-rose-900 underline decoration-rose-900/30 underline-offset-4 hover:text-rose-950"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>
              </div>

              {!editingObjective ? (
                <p className="mt-1.5 text-sm font-medium text-[#0F172A]">
                  <span className="text-[#0F172A]/65">Goal: </span>
                  {graph.rawIntent}
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  <label htmlFor="edit-objective-input" className="block text-xs font-semibold text-[#0F172A]">
                    Revise your intention (affected answers will be marked for review):
                  </label>
                  <textarea
                    id="edit-objective-input"
                    rows={2}
                    value={objectiveDraft}
                    onChange={(e) => setObjectiveDraft(e.target.value)}
                    className="w-full rounded-xl border border-white/60 bg-white/40 px-3 py-2 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:bg-white/65 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingObjective(false)}
                      className="rounded-lg border border-white/60 bg-white/30 px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-white/50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveObjectiveEdit}
                      className="rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                    >
                      Update &amp; Review Affected
                    </button>
                  </div>
                </div>
              )}

              {/* Subtle progress dots matching exact step count */}
              <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
                {hasUnsupportedBoundary ? (
                  <span className="h-1.5 flex-1 rounded-full bg-rose-700/80" />
                ) : (
                  <>
                    {questionNodes.map((n, idx) => {
                      const isCurrent = stage === 'question' && idx === safeStepIndex;
                      const isConfirmed = n.status === 'CONFIRMED';
                      return (
                        <span
                          key={n.nodeId}
                          className={`h-1.5 flex-1 rounded-full ${
                            isCurrent
                              ? 'bg-[#0F172A]'
                              : isConfirmed
                                ? 'bg-[#1E3A8A]/70'
                                : 'bg-white/55'
                          }`}
                        />
                      );
                    })}
                    <span
                      className={`h-1.5 flex-1 rounded-full ${
                        stage === 'review'
                          ? 'bg-[#0F172A]'
                          : stage === 'compile'
                            ? 'bg-[#1E3A8A]/70'
                            : 'bg-white/55'
                      }`}
                    />
                  </>
                )}
              </div>
            </div>

            {recalibrationNotice && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50/75 px-4 py-3 text-xs font-medium text-amber-950 backdrop-blur-md"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{recalibrationNotice}</span>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2.5 rounded-xl border border-rose-300/85 bg-rose-50/80 px-4 py-3 text-xs font-medium text-rose-950 backdrop-blur-md"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                  <span>{actionError}</span>
                </div>
                <button type="button" onClick={() => setActionError(null)} aria-label="Dismiss error" className="p-0.5">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {compiledPrompt && compiledStale && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/85 bg-amber-50/80 px-4 py-3 text-xs font-semibold text-amber-950 backdrop-blur-md"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>STALE OUTPUT — your choices changed since the last prompt compilation.</span>
                </div>
                <button
                  type="button"
                  disabled={!necessity.engineeringReady}
                  onClick={handleCompilePrompt}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                    necessity.engineeringReady
                      ? 'bg-[#0F172A] text-white hover:bg-[#1E3A8A]'
                      : 'cursor-not-allowed bg-white/50 text-slate-500'
                  }`}
                >
                  Recompile
                </button>
              </div>
            )}

            {/* SINGLE PRIMARY QUESTION AT A TIME */}
            {stage === 'question' && currentQuestionNode && (
              <div className="rounded-2xl border border-white/50 bg-white/25 p-5 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-md sm:p-7">
                {currentQuestionNode.unsupportedDomain ? (
                  <div>
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-rose-900 uppercase">
                      Capability boundary
                    </p>
                    <h1 className="mt-1.5 font-serif text-2xl font-semibold text-[#0F172A]">
                      Outside supported website discovery
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-[#0F172A]/85">
                      Intent Studio Public Alpha provides rule-based discovery for portfolios,
                      business sites, SaaS landing pages, and online stores. It cannot safely invent
                      requirements for other engineering domains.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setObjectiveDraft(graph.rawIntent);
                          setEditingObjective(true);
                        }}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Revise intention
                      </button>
                      <button
                        type="button"
                        onClick={() => setStage('review')}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/35 px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-white/55"
                      >
                        Continue to Review
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  (() => {
                    const copy = QUESTION_COPY[currentQuestionNode.nodeId];
                    const visualOptions = copy?.options ?? [];
                    const isCustomOpen =
                      customModeByNode[currentQuestionNode.nodeId] ||
                      Boolean(currentQuestionNode.customAnswer && currentQuestionNode.status !== 'CONFIRMED');
                    const customDraft =
                      customDraftByNode[currentQuestionNode.nodeId] ?? currentQuestionNode.customAnswer ?? '';

                    return (
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold tracking-wider text-[#1E3A8A] uppercase">
                            {currentQuestionNode.blocking ? 'Required question' : 'Optional question'}
                          </span>
                          {currentQuestionNode.status === 'STALE' && (
                            <span className="rounded-full border border-amber-300/80 bg-amber-50/80 px-2.5 py-0.5 text-[10px] font-semibold text-amber-950">
                              Please review affected choice
                            </span>
                          )}
                        </div>

                        <h1 className="mt-1.5 font-serif text-2xl font-semibold text-[#0F172A] sm:text-3xl">
                          {copy?.question || currentQuestionNode.description}
                        </h1>
                        <p className="mt-1.5 text-sm text-[#0F172A]/80">
                          {copy?.helper || 'Choose an option below.'}
                        </p>

                        {/* Large Visual Selection Boxes */}
                        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {visualOptions.map((opt) => {
                            const Icon = opt.icon;
                            const isSelectedConfirmed =
                              currentQuestionNode.status === 'CONFIRMED' &&
                              currentQuestionNode.value === opt.value &&
                              !isCustomOpen;
                            const isSuggested =
                              currentQuestionNode.status !== 'CONFIRMED' &&
                              currentQuestionNode.value === opt.value &&
                              !isCustomOpen;

                            return (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={isSelectedConfirmed}
                                onClick={() => handleSelectOption(currentQuestionNode, opt.value)}
                                className={`group flex flex-col items-start rounded-xl border p-4 text-left backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                                  isSelectedConfirmed
                                    ? 'border-[#0F172A] bg-white/60 ring-2 ring-[#0F172A]/20'
                                    : isSuggested
                                      ? 'border-[#1E3A8A]/60 bg-white/40 hover:bg-white/55'
                                      : 'border-white/55 bg-white/25 hover:border-white/85 hover:bg-white/40'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between">
                                  <div
                                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                                      isSelectedConfirmed
                                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                        : 'border-white/60 bg-white/45 text-[#1E3A8A]'
                                    }`}
                                  >
                                    <Icon className="h-4 w-4" />
                                  </div>
                                  {isSelectedConfirmed && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0F172A] px-2 py-0.5 text-[10px] font-semibold text-white">
                                      <Check className="h-3 w-3" />
                                      Selected
                                    </span>
                                  )}
                                  {isSuggested && (
                                    <span className="rounded-full border border-[#1E3A8A]/30 bg-white/60 px-2 py-0.5 text-[10px] font-semibold text-[#1E3A8A]">
                                      Suggested · tap to confirm
                                    </span>
                                  )}
                                </div>

                                <span className="mt-3 font-serif text-lg font-semibold text-[#0F172A]">
                                  {opt.title}
                                </span>
                                <span className="mt-1 text-xs leading-relaxed text-[#0F172A]/75">
                                  {opt.description}
                                </span>
                              </button>
                            );
                          })}

                          {/* Custom Selection Box */}
                          <button
                            type="button"
                            aria-pressed={isCustomOpen}
                            onClick={() =>
                              setCustomModeByNode((prev) => ({ ...prev, [currentQuestionNode.nodeId]: true }))
                            }
                            className={`flex flex-col items-start rounded-xl border p-4 text-left backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                              isCustomOpen
                                ? 'border-[#0F172A] bg-white/55 ring-2 ring-[#0F172A]/20'
                                : 'border-white/55 bg-white/25 hover:border-white/85 hover:bg-white/40'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <div
                                className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                                  isCustomOpen
                                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                    : 'border-white/60 bg-white/45 text-[#1E3A8A]'
                                }`}
                              >
                                <SlidersHorizontal className="h-4 w-4" />
                              </div>
                              {isCustomOpen && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#0F172A] px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Custom
                                </span>
                              )}
                            </div>
                            <span className="mt-3 font-serif text-lg font-semibold text-[#0F172A]">
                              Custom
                            </span>
                            <span className="mt-1 text-xs leading-relaxed text-[#0F172A]/75">
                              Describe a specific requirement in your own words.
                            </span>
                          </button>
                        </div>

                        {/* Contextual Custom Requirement Input */}
                        {isCustomOpen && (
                          <div className="mt-4 rounded-xl border border-white/65 bg-white/40 p-4 backdrop-blur-sm">
                            <label
                              htmlFor={`custom-input-${currentQuestionNode.nodeId}`}
                              className="block text-xs font-semibold text-[#0F172A]"
                            >
                              Describe your requirement in your own words:
                            </label>
                            <textarea
                              id={`custom-input-${currentQuestionNode.nodeId}`}
                              rows={2}
                              value={customDraft}
                              onChange={(e) =>
                                setCustomDraftByNode((prev) => ({
                                  ...prev,
                                  [currentQuestionNode.nodeId]: e.target.value,
                                }))
                              }
                              placeholder="Type your custom requirement..."
                              className="mt-2 w-full rounded-xl border border-white/70 bg-white/55 px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-600 focus:border-[#1E3A8A] focus:bg-white/80 focus:outline-none"
                            />
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[11px] text-[#0F172A]/80">
                                Preserved in project evidence; custom text stays unresolved unless matched to a supported option above.
                              </p>
                              <button
                                type="button"
                                onClick={() => handleSaveCustomAnswer(currentQuestionNode)}
                                className="rounded-lg bg-[#0F172A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                              >
                                Save custom note
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Contradiction inline guidance if E-commerce + static/OAuth2 */}
                        {necessity.classification === 'BLOCKED_CONTRADICTION' &&
                          currentQuestionNode.nodeId === 'q-auth-payments' && (
                            <div className="mt-4 rounded-xl border border-rose-300/90 bg-rose-50/85 p-3.5 text-xs font-medium text-rose-950">
                              Online stores require accounts and payment protection. Choose{' '}
                              <strong>Accounts &amp; online payments</strong> above, or go back and change
                              your website type.
                            </div>
                          )}

                        {/* Navigation & Deferral Controls */}
                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/40 pt-4">
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={goBackStep}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/60 bg-white/35 px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-white/55"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                              Back
                            </button>

                            <button
                              type="button"
                              onClick={() => handleNotSureYet(currentQuestionNode)}
                              className="min-h-[36px] text-xs font-medium text-[#0F172A]/80 underline decoration-[#0F172A]/30 underline-offset-4 hover:text-[#0F172A]"
                            >
                              Not sure yet
                            </button>

                            {!currentQuestionNode.blocking && (
                              <button
                                type="button"
                                onClick={() => handleSkipOptional(currentQuestionNode)}
                                className="min-h-[36px] text-xs font-medium text-[#0F172A]/80 underline decoration-[#0F172A]/30 underline-offset-4 hover:text-[#0F172A]"
                              >
                                Skip for now
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={goForwardStep}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                          >
                            Continue
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {/* FINAL REVIEW — COMPACT SUMMARY + EDITING + RECALIBRATION + READINESS GATE */}
            {stage === 'review' && (
              <div className="rounded-2xl border border-white/50 bg-white/25 p-5 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-md sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="font-serif text-2xl font-semibold text-[#0F172A]">
                      Review your choices
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-[#0F172A]/85">
                      {getFriendlyBlockingExplanation(necessity, graph)}
                    </p>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border px-3 py-1 text-xs font-semibold ${
                      necessity.engineeringReady
                        ? 'border-emerald-300/90 bg-emerald-50/85 text-emerald-950'
                        : 'border-amber-300/90 bg-amber-50/85 text-amber-950'
                    }`}
                  >
                    {necessity.engineeringReady ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    {necessity.engineeringReady ? 'Ready to compile' : 'Action needed'}
                  </span>
                </div>

                {/* Compact Choice Rows */}
                <div className="mt-5 divide-y divide-white/45 rounded-xl border border-white/55 bg-white/30">
                  {questionNodes.map((n, idx) => {
                    const copy = QUESTION_COPY[n.nodeId];
                    const isConfirmed = n.status === 'CONFIRMED';
                    const isStale = n.status === 'STALE';
                    const isRejected = n.status === 'REJECTED';
                    return (
                      <div
                        key={n.nodeId}
                        className="flex flex-col justify-between gap-2 px-4 py-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[#0F172A]">
                              {copy?.shortLabel || n.description}
                            </span>
                            {n.blocking && !isConfirmed && !n.unsupportedDomain && (
                              <span className="rounded bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950">
                                Required
                              </span>
                            )}
                            {isStale && (
                              <span className="rounded bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950">
                                Needs review
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-sm font-medium text-[#0F172A]/85">
                            {getFriendlyChoiceTitle(n)}
                            {!isConfirmed && !isRejected && !n.unsupportedDomain && !n.customAnswer && n.value && ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          aria-label={`Edit ${copy?.shortLabel || n.nodeId}`}
                          onClick={() => {
                            setStepIndex(idx);
                            setStage('question');
                          }}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 self-start rounded-lg border border-white/65 bg-white/40 px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-white/65 sm:self-center"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Optional Contextual Technical Details */}
                <div className="mt-4">
                  <button
                    type="button"
                    aria-expanded={showTechnicalDetails}
                    onClick={() => setShowTechnicalDetails((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A]/80 underline decoration-[#0F172A]/30 underline-offset-4 hover:text-[#0F172A]"
                  >
                    <span>Technical details &amp; readiness status</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showTechnicalDetails ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showTechnicalDetails && (
                    <div className="mt-2.5 rounded-xl border border-white/50 bg-white/35 p-3.5 font-mono text-[11px] text-[#0F172A]">
                      <p>
                        Classification: <strong>{necessity.classification}</strong> ({necessity.stoppingReason})
                      </p>
                      <p className="mt-1">
                        Blocking open: {necessity.blockingOpen.length > 0 ? necessity.blockingOpen.join(', ') : 'none'}
                      </p>
                      <ul className="mt-2 space-y-1">
                        {graph.nodes.map((n) => (
                          <li key={n.nodeId}>
                            [{n.nodeId}] {n.status} · {n.value ?? 'null'}
                            {n.customAnswer ? ` · customNote="${n.customAnswer}"` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/40 pt-4">
                  <button
                    type="button"
                    onClick={goBackStep}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/60 bg-white/35 px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-white/55"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/60 bg-white/35 px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-white/55"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      disabled={!necessity.engineeringReady}
                      onClick={handleCompilePrompt}
                      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold uppercase tracking-wider ${
                        necessity.engineeringReady
                          ? 'bg-[#0F172A] text-white hover:bg-[#1E3A8A]'
                          : 'cursor-not-allowed border border-white/50 bg-white/30 text-[#0F172A]/45'
                      }`}
                    >
                      Compile prompt
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* COMPILED PROMPT & EXPORT */}
            {stage === 'compile' && (
              <div className="rounded-2xl border border-white/50 bg-white/25 p-5 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-md sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h1 className="font-serif text-2xl font-semibold text-[#0F172A]">
                      Engineering Specification
                    </h1>
                    <p className="mt-1 text-xs text-[#0F172A]/80">
                      Deterministic specification compiled locally from your confirmed choices.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!necessity.engineeringReady}
                      onClick={handleCompilePrompt}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold ${
                        necessity.engineeringReady
                          ? 'bg-[#0F172A] text-white hover:bg-[#1E3A8A]'
                          : 'cursor-not-allowed bg-white/35 text-[#0F172A]/45'
                      }`}
                    >
                      Compile prompt
                    </button>
                    <button
                      type="button"
                      disabled={!compiledPrompt || compiledStale}
                      onClick={handleCopyPrompt}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                        compiledPrompt && !compiledStale
                          ? 'border-white/65 bg-white/45 text-[#0F172A] hover:bg-white/70'
                          : 'cursor-not-allowed border-white/40 bg-white/20 text-[#0F172A]/45'
                      }`}
                    >
                      {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-800" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedPrompt ? 'Copied' : 'Copy prompt'}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-white/70"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setStage('review')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/65 bg-white/45 px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-white/70"
                    >
                      Edit choices
                    </button>
                  </div>
                </div>

                {!necessity.engineeringReady && (
                  <div className="mt-4 rounded-xl border border-rose-300/90 bg-rose-50/85 p-3.5 text-xs font-medium text-rose-950">
                    <strong>Compilation blocked ({necessity.classification}):</strong>{' '}
                    {getFriendlyBlockingExplanation(necessity, graph)}
                  </div>
                )}

                {compiledPrompt ? (
                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between text-xs text-[#0F172A]/80">
                      <span>Compiler: {compiledPrompt.compilerVersion ?? 'cycle01-v1'}</span>
                      <span className={`font-semibold ${compiledStale ? 'text-amber-900' : 'text-emerald-950'}`}>
                        {compiledStale ? 'STALE OUTPUT (recompile required)' : compiledPrompt.classification}
                      </span>
                    </div>
                    <pre className="max-h-[400px] overflow-auto rounded-xl border border-white/45 bg-[#0F172A]/88 p-4 font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap backdrop-blur-md">
                      {compiledPrompt.markdown}
                    </pre>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-white/50 bg-white/30 p-8 text-center text-xs text-[#0F172A]/80">
                    Click &ldquo;Compile prompt&rdquo; above after resolving all required items in Review.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quiet footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center justify-between gap-2 px-6 pb-6 text-center text-[11px] font-medium text-[#0F172A]/85 sm:flex-row">
        <p className="italic drop-shadow-[0_1px_10px_rgba(255,255,255,0.95)]">
          Its beginning is an identity, not a boundary.
        </p>
        <p className="drop-shadow-[0_1px_10px_rgba(255,255,255,0.95)]">
          Sky photograph: Taylor Van Riper (Unsplash, local WebP)
        </p>
      </footer>

      {/* Import Project JSON Modal */}
      {showImportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-json-title"
          data-lenis-prevent
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xl rounded-2xl border border-white/80 bg-white/92 p-6 text-[#0F172A] shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="import-json-title" className="flex items-center gap-2 font-serif text-xl font-semibold">
                  <FileJson className="h-5 w-5 text-[#1E3A8A]" />
                  Import Project JSON
                </h2>
                <p className="mt-1 text-xs text-slate-700">
                  Validated strictly by the Intent Compiler schema, dependency, cycle, and capability-boundary gates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close import modal"
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <label htmlFor="import-file-input" className="block text-xs font-medium text-slate-800">
                Load from a `.json` file or paste JSON below:
              </label>
              <input
                id="import-file-input"
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="mt-2 block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0F172A] hover:file:bg-slate-200"
              />
              <textarea
                aria-label="Project JSON content"
                rows={8}
                value={importJsonText}
                onChange={(e) => {
                  setImportJsonText(e.target.value);
                  if (importError) setImportError(null);
                }}
                placeholder='{"rawIntent": "...", "nodes": [...]}'
                className="mt-3 w-full rounded-xl border border-slate-300 bg-white/80 p-3 font-mono text-xs text-[#0F172A] focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
              />
              {importError && (
                <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  {importError}
                </p>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="min-h-[40px] rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
              >
                Validate &amp; Import
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
