import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  Info,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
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

type StudioStage = 'initial' | 'discovery' | 'confirm' | 'review' | 'compile';

const STORAGE_KEY = 'vibegraph_intent_studio_v01';
const META_STORAGE_KEY = 'vibegraph_intent_studio_meta_v01';

interface PersistedMeta {
  stage: StudioStage;
  compiledPrompt: CompiledEngineeringPrompt | null;
  compiledStale: boolean;
}

const NODE_DISPLAY_NAMES: Record<string, string> = {
  'req-objective': 'Project Objective',
  'q-site-type': 'Website Category',
  'q-auth-payments': 'Authentication & Payment Compliance',
  'q-hosting': 'Deployment Target & Edge Caching',
  'q-domain-expert': 'Domain Capability Boundary',
};

function getNodeTitle(node: IntentNode): string {
  return NODE_DISPLAY_NAMES[node.nodeId] || node.label || node.nodeId;
}

function getStatusPresentation(node: IntentNode): { label: string; className: string } {
  if (node.unsupportedDomain) {
    return {
      label: 'Unsupported Domain',
      className: 'border-rose-300/80 bg-rose-50/90 text-rose-900',
    };
  }
  switch (node.status) {
    case 'CONFIRMED':
      return {
        label: 'Confirmed',
        className: 'border-emerald-300/80 bg-emerald-50/90 text-emerald-900',
      };
    case 'STALE':
      return {
        label: 'Needs Reconfirmation',
        className: 'border-amber-300/90 bg-amber-50/95 text-amber-900',
      };
    case 'REJECTED':
      return {
        label: 'Excluded',
        className: 'border-slate-300 bg-slate-100/90 text-slate-700',
      };
    case 'INFERRED':
      return {
        label: 'Inferred · Confirm',
        className: 'border-sky-300/80 bg-sky-50/90 text-sky-900',
      };
    case 'RECOMMENDED':
      return {
        label: 'Recommended · Confirm',
        className: 'border-indigo-300/80 bg-indigo-50/90 text-indigo-900',
      };
    default:
      return {
        label: 'Unresolved',
        className: 'border-slate-300/90 bg-white/85 text-slate-800',
      };
  }
}

function getBlockingExplanation(necessity: NecessityAssessment, graph: IntentGraph): string {
  const hasUnsupported = graph.nodes.some((n) => n.unsupportedDomain && n.blocking);
  if (hasUnsupported && necessity.blockingOpen.includes('q-domain-expert')) {
    return 'This intention sits outside the supported website domain rules. Revise your objective to a website, portfolio, business site, SaaS landing page, or e-commerce project, or export the project JSON for domain-expert review.';
  }
  switch (necessity.classification) {
    case 'ENGINEERING_READY':
      return 'All mandatory requirements and dependency constraints are confirmed. You can compile the deterministic engineering specification.';
    case 'BLOCKED_CONTRADICTION':
      return 'Contradiction detected: e-commerce websites require PCI-DSS / Stripe Checkout + OAuth2. Static-only or OAuth2-only authentication cannot satisfy payment compliance.';
    case 'BLOCKED_EMPTY_GRAPH':
      return 'Project graph has no requirement nodes. Begin discovery from a clear intention first.';
    case 'BLOCKED_MISSING_DEPENDENCY':
      return `A requirement references a missing dependency (${necessity.stoppingReason.replace('UNKNOWN_DEP:', '')}). Revise or re-import a valid graph.`;
    case 'BLOCKED_DEPENDENCY_CYCLE':
      return 'A circular dependency exists in the requirement graph and must be resolved before compilation.';
    case 'BLOCKED_UNRESOLVED_REQUIREMENTS':
    default: {
      const names = necessity.blockingOpen.map((id) => NODE_DISPLAY_NAMES[id] || id);
      return names.length > 0
        ? `Confirm or reconfirm required items before compilation: ${names.join(', ')}.`
        : 'Mandatory requirements remain unresolved.';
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
      corruptedNotice: 'Local browser storage is unavailable; session changes will stay in memory.',
    };
  }

  if (!rawGraph) {
    return { graph: null, meta: null, corruptedNotice: null };
  }

  try {
    const validated = importProjectJson(rawGraph);
    let parsedMeta: PersistedMeta | null = null;
    try {
      const rawMeta = localStorage.getItem(META_STORAGE_KEY);
      if (rawMeta) {
        const candidate = JSON.parse(rawMeta) as Partial<PersistedMeta>;
        const allowedStages: StudioStage[] = ['initial', 'discovery', 'confirm', 'review', 'compile'];
        if (candidate && typeof candidate === 'object' && allowedStages.includes(candidate.stage as StudioStage)) {
          parsedMeta = {
            stage: candidate.stage as StudioStage,
            compiledPrompt: candidate.compiledPrompt ?? null,
            compiledStale: Boolean(candidate.compiledStale),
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
      corruptedNotice:
        'Previously saved local project data was corrupted or incompatible and has been safely cleared.',
    };
  }
}

export function StudioPage() {
  const initialSaved = useMemo(() => loadSavedProject(), []);

  const [graph, setGraph] = useState<IntentGraph | null>(initialSaved.graph);
  const [stage, setStage] = useState<StudioStage>(
    initialSaved.graph ? (initialSaved.meta?.stage && initialSaved.meta.stage !== 'initial' ? initialSaved.meta.stage : 'discovery') : 'initial'
  );
  const [intentInput, setIntentInput] = useState<string>(initialSaved.graph?.rawIntent ?? '');
  const [intentionError, setIntentionError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [recalibrationNotice, setRecalibrationNotice] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialSaved.corruptedNotice);

  const [compiledPrompt, setCompiledPrompt] = useState<CompiledEngineeringPrompt | null>(
    initialSaved.meta?.compiledPrompt ?? null
  );
  const [compiledStale, setCompiledStale] = useState<boolean>(
    initialSaved.meta?.compiledStale ?? false
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Saved project preview when user lands on 'initial' while a project exists (e.g. from Edit/Initial toggle)
  const [editingObjective, setEditingObjective] = useState(false);
  const [objectiveDraft, setObjectiveDraft] = useState('');

  // Custom invalid-value test/input state per node (optional custom entry, still strictly validated by answerNode)
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});

  // Import JSON modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const persistState = (
    nextGraph: IntentGraph | null,
    nextStage: StudioStage,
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
        compiledPrompt: nextCompiled,
        compiledStale: nextStale,
      };
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
    } catch {
      setStorageNotice('Unable to save project locally (browser storage quota or privacy restriction).');
    }
  };

  useEffect(() => {
    if (graph) {
      persistState(graph, stage, compiledPrompt, compiledStale);
    }
  }, [graph, stage, compiledPrompt, compiledStale]);

  const necessity: NecessityAssessment | null = useMemo(() => {
    if (!graph) return null;
    return assessNecessity(graph);
  }, [graph]);

  const requirementNodes = useMemo(
    () => (graph ? graph.nodes.filter((n) => n.nodeId !== 'req-objective') : []),
    [graph]
  );

  const handleBeginDiscovery = (e?: React.FormEvent) => {
    e?.preventDefault();
    setIntentionError(null);
    setActionError(null);
    setRecalibrationNotice(null);

    try {
      const decomposed = decomposeIntent(intentInput);
      setGraph(decomposed);
      setCompiledPrompt(null);
      setCompiledStale(false);
      setStage('discovery');
      setDraftValues({});
      persistState(decomposed, 'discovery', null, false);
    } catch (err) {
      setIntentionError(err instanceof Error ? err.message : 'Please describe your intention before beginning discovery.');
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
      const names = staleNodes.map((id) => NODE_DISPLAY_NAMES[id] || id).join(', ');
      setRecalibrationNotice(
        `${changedLabel ? `Updated ${changedLabel}. ` : ''}Dependent requirements marked stale and need reconfirmation: ${names}.`
      );
    } else {
      setRecalibrationNotice(null);
    }
  };

  const handleSelectOrConfirmNode = (node: IntentNode, valueToApply: string) => {
    if (!graph) return;
    setActionError(null);
    try {
      const cloned: IntentGraph = structuredClone(graph);
      const target = cloned.nodes.find((n) => n.nodeId === node.nodeId);
      const wasConfirmed = target?.status === 'CONFIRMED';

      if (wasConfirmed && target?.value !== valueToApply.trim()) {
        const { graph: updated, staleNodes } = recalibrateOnChange(cloned, node.nodeId, valueToApply);
        applyGraphMutation(updated, staleNodes, getNodeTitle(node));
      } else {
        const updated = answerNode(cloned, node.nodeId, valueToApply);
        applyGraphMutation(updated);
      }
      setDraftValues((prev) => ({ ...prev, [node.nodeId]: valueToApply }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update requirement.');
    }
  };

  const handleRejectNode = (node: IntentNode) => {
    if (!graph) return;
    setActionError(null);
    try {
      const cloned: IntentGraph = structuredClone(graph);
      const updated = rejectNode(cloned, node.nodeId);
      applyGraphMutation(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not exclude requirement.');
    }
  };

  const handleSaveObjectiveEdit = () => {
    if (!graph) return;
    setActionError(null);
    try {
      const cloned: IntentGraph = structuredClone(graph);
      const { graph: updated, staleNodes } = recalibrateOnChange(cloned, 'req-objective', objectiveDraft);
      setIntentInput(updated.rawIntent);
      setEditingObjective(false);
      applyGraphMutation(updated, staleNodes, 'Project Objective');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Objective must be a non-empty description.');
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
      setActionError('Clipboard access was denied by the browser. Copy directly from the specification preview.');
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
      setStage('confirm');
      setShowImportModal(false);
      setImportJsonText('');
      persistState(imported, 'confirm', null, false);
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
    setDraftValues({});
    setStage('initial');
    persistState(null, 'initial', null, false);
  };

  const confirmedNodes = requirementNodes.filter((n) => n.status === 'CONFIRMED');
  const staleNodesList = requirementNodes.filter((n) => n.status === 'STALE');
  const requiredOpenNodes = requirementNodes.filter(
    (n) => n.blocking && n.status !== 'CONFIRMED' && !n.unsupportedDomain
  );
  const optionalOpenNodes = requirementNodes.filter(
    (n) => !n.blocking && n.status !== 'CONFIRMED' && n.status !== 'STALE'
  );
  const unsupportedNodes = requirementNodes.filter((n) => n.unsupportedDomain);

  return (
    <section
      aria-label="Intent Studio"
      className="relative isolate flex min-h-[calc(100vh-3.5rem)] w-full flex-col justify-between overflow-x-hidden text-[#0F172A]"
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
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#0c2d5c]/20 via-white/10 to-white/35"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pt-6 pb-8 sm:px-6 sm:pt-10">
        {storageNotice && (
          <div
            role="status"
            className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200/90 bg-white/85 px-4 py-3 text-xs text-slate-800 shadow-sm backdrop-blur-md"
          >
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{storageNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setStorageNotice(null)}
              aria-label="Dismiss storage notice"
              className="rounded p-1 text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* STAGE 1 — INITIAL HUMAN INTENTION */}
        {stage === 'initial' && (
          <div className="flex flex-1 flex-col items-center justify-center py-6 sm:py-10">
            <div className="w-full max-w-2xl text-center">
              <p className="font-mono text-[11px] font-semibold tracking-[0.26em] text-[#0F172A] uppercase drop-shadow-[0_1px_12px_rgba(255,255,255,0.9)]">
                From Intent to Evidence.
              </p>
              <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-[#0F172A] drop-shadow-[0_2px_20px_rgba(255,255,255,0.85)] sm:text-6xl">
                Intent Studio
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-xs font-medium leading-relaxed text-[#0F172A]/85 drop-shadow-[0_1px_12px_rgba(255,255,255,0.95)] sm:text-sm">
                Rule-based website discovery · Local-first ·{' '}
                <span className="text-[#1E3A8A]">Public Alpha v0.1.2</span>
              </p>
            </div>

            <form
              onSubmit={handleBeginDiscovery}
              className="mt-8 w-full max-w-2xl rounded-2xl border border-white/85 bg-white/70 p-6 shadow-[0_24px_64px_-24px_rgba(15,23,42,0.28)] backdrop-blur-xl sm:p-8"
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
                className="mt-4 w-full resize-none rounded-xl border border-slate-300/80 bg-white/85 px-4 py-3.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-slate-500 focus:border-[#1E3A8A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 sm:text-base"
              />

              {intentionError && (
                <p role="alert" className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-rose-800">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {intentionError}
                </p>
              )}

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] leading-relaxed text-slate-700">
                  Deterministic compiler in your browser. Live AI reasoning and cloud persistence are not enabled in Public Alpha.
                </p>
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-6 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-sm transition-colors hover:bg-[#1E3A8A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] motion-reduce:transition-none"
                >
                  Begin discovery
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>

            {/* Discreet access to saved session or JSON import */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-[#0F172A]">
              {graph && (
                <button
                  type="button"
                  onClick={() => setStage('discovery')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/80 bg-white/75 px-4 py-1.5 shadow-sm backdrop-blur-md transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] motion-reduce:transition-none"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#1E3A8A]" />
                  Resume saved project: &ldquo;{graph.rawIntent.slice(0, 32)}
                  {graph.rawIntent.length > 32 ? '…' : ''}&rdquo;
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setShowImportModal(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/75 bg-white/60 px-4 py-1.5 text-slate-800 backdrop-blur-md transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] motion-reduce:transition-none"
              >
                <Upload className="h-3.5 w-3.5 text-[#1E3A8A]" />
                Import project JSON
              </button>
            </div>
          </div>
        )}

        {/* STAGES 2–5 — PROGRESSIVE DISCOVERY WORKSPACE */}
        {stage !== 'initial' && graph && necessity && (
          <div className="flex flex-1 flex-col gap-5 pb-6">
            {/* Editorial Header & Stage Progression */}
            <div className="rounded-2xl border border-white/85 bg-white/72 p-5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.24)] backdrop-blur-xl sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-semibold tracking-[0.22em] text-[#1E3A8A] uppercase">
                    Intent Studio · Public Alpha v0.1.2 · Local-first
                  </p>
                  <h1 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
                    From Intent to Evidence
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setObjectiveDraft(graph.rawIntent);
                      setEditingObjective((v) => !v);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit intention
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportError(null);
                      setShowImportModal(true);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProject}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>
              </div>

              {/* Objective banner / editor */}
              <div className="mt-4 rounded-xl border border-slate-200/90 bg-white/80 p-3.5">
                {!editingObjective ? (
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-600 uppercase">
                        Human Intention
                      </span>
                      <p className="mt-0.5 text-sm font-medium text-[#0F172A]">{graph.rawIntent}</p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center self-start rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase sm:self-center ${
                        necessity.engineeringReady
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      {necessity.engineeringReady ? 'Engineering Ready' : necessity.classification}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <label htmlFor="edit-objective-input" className="block text-xs font-semibold text-[#0F172A]">
                      Revise your intention (modifying the objective marks dependent requirements stale):
                    </label>
                    <textarea
                      id="edit-objective-input"
                      rows={2}
                      value={objectiveDraft}
                      onChange={(e) => setObjectiveDraft(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingObjective(false)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveObjectiveEdit}
                        className="rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                      >
                        Update &amp; Recalibrate
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Progressive stage tabs */}
              <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Discovery stages">
                {(
                  [
                    { id: 'discovery', label: '1. Discovery' },
                    { id: 'confirm', label: '2. Confirmation' },
                    { id: 'review', label: '3. Readiness Review' },
                    { id: 'compile', label: '4. Prompt & Export' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={stage === tab.id}
                    onClick={() => setStage(tab.id)}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                      stage === tab.id
                        ? 'bg-[#0F172A] text-white shadow-sm'
                        : 'border border-white/80 bg-white/65 text-slate-800 hover:bg-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Notices: recalibration, engine error, stale compiled output */}
            {recalibrationNotice && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-950 shadow-sm backdrop-blur-md"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{recalibrationNotice}</span>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2.5 rounded-xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-xs font-medium text-rose-950 shadow-sm backdrop-blur-md"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                  <span>{actionError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Dismiss error"
                  className="rounded p-0.5 hover:bg-rose-200/60"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {compiledPrompt && compiledStale && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs font-semibold text-amber-950 shadow-sm backdrop-blur-md"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>STALE OUTPUT — requirements changed after the previous compilation. Recompile to refresh.</span>
                </div>
                <button
                  type="button"
                  onClick={handleCompilePrompt}
                  className="shrink-0 rounded-lg bg-[#0F172A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E3A8A]"
                >
                  Recompile
                </button>
              </div>
            )}

            {/* STAGE 2 & 3 — DISCOVERY / CONFIRMATION */}
            {(stage === 'discovery' || stage === 'confirm') && (
              <div className="space-y-4">
                {requirementNodes.map((node) => {
                  const badge = getStatusPresentation(node);
                  const selectedDraft = draftValues[node.nodeId] ?? node.value ?? '';
                  const depLabels = (node.dependsOn || []).map((id) => NODE_DISPLAY_NAMES[id] || id);

                  return (
                    <div
                      key={node.nodeId}
                      className="rounded-2xl border border-white/85 bg-white/75 p-5 shadow-[0_16px_40px_-24px_rgba(15,23,42,0.2)] backdrop-blur-xl sm:p-6"
                    >
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] font-semibold tracking-wider text-[#1E3A8A] uppercase">
                              {node.category || 'requirement'} · {node.blocking ? 'Required' : 'Optional'}
                            </span>
                            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                              {badge.label}
                            </span>
                          </div>
                          <h2 className="mt-1.5 font-serif text-lg font-semibold text-[#0F172A]">
                            {getNodeTitle(node)}
                          </h2>
                          <p className="mt-1 text-sm text-slate-700">{node.description}</p>
                          {depLabels.length > 0 && (
                            <p className="mt-1 text-[11px] text-slate-600">
                              Depends on: {depLabels.join(', ')}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-left sm:text-right">
                          <span className="font-mono text-[10px] text-slate-500 uppercase">Current value</span>
                          <p className="text-xs font-semibold text-[#0F172A]">{node.value ?? 'Not yet selected'}</p>
                        </div>
                      </div>

                      {node.unsupportedDomain ? (
                        <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50/90 p-3.5 text-xs leading-relaxed text-rose-950">
                          <p className="font-semibold">Capability boundary active</p>
                          <p className="mt-1">
                            This rule-based website compiler cannot invent domain-specific architecture outside website,
                            portfolio, business, SaaS landing, or e-commerce domains. Revise your intention above or
                            export JSON for domain-expert review.
                          </p>
                        </div>
                      ) : Array.isArray(node.options) && node.options.length > 0 ? (
                        <div className="mt-4 space-y-3">
                          <div className="flex flex-wrap gap-2">
                            {node.options.map((opt) => {
                              const isCurrentConfirmed = node.status === 'CONFIRMED' && node.value === opt;
                              const isSuggested = node.value === opt && node.status !== 'CONFIRMED';
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleSelectOrConfirmNode(node, opt)}
                                  className={`min-h-[42px] rounded-xl border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                                    isCurrentConfirmed
                                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                      : isSuggested
                                        ? 'border-[#1E3A8A]/60 bg-sky-50/95 text-[#0F172A] hover:bg-[#1E3A8A] hover:text-white'
                                        : 'border-slate-300/90 bg-white/85 text-slate-800 hover:border-[#1E3A8A] hover:bg-white'
                                  }`}
                                >
                                  {opt}
                                  {isSuggested && ' (Confirm suggestion)'}
                                  {isCurrentConfirmed && ' ✓'}
                                </button>
                              );
                            })}
                          </div>

                          {!node.blocking && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleRejectNode(node)}
                                className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                              >
                                Exclude optional requirement
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={selectedDraft}
                            onChange={(e) => setDraftValues((prev) => ({ ...prev, [node.nodeId]: e.target.value }))}
                            placeholder="Enter value..."
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSelectOrConfirmNode(node, selectedDraft)}
                            className="min-h-[40px] rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                          >
                            Confirm requirement
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStage(stage === 'confirm' ? 'discovery' : 'initial')}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/85 bg-white/75 px-4 py-2 text-xs font-semibold text-[#0F172A] backdrop-blur-md hover:bg-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {stage === 'confirm' ? 'Back to Discovery' : 'Back to Intention'}
                  </button>

                  <div className="flex flex-wrap gap-2">
                    {stage === 'discovery' && (
                      <button
                        type="button"
                        onClick={() => setStage('confirm')}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3A8A]/30 bg-white/85 px-5 py-2 text-xs font-semibold text-[#0F172A] backdrop-blur-md hover:bg-white"
                      >
                        Review &amp; Confirm Dependencies
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStage('review')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
                    >
                      Continue to Readiness Review
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STAGE 4 — UNRESOLVED REQUIREMENT REVIEW */}
            {stage === 'review' && (
              <div className="rounded-2xl border border-white/85 bg-white/78 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-xl">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-200/90 pb-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1E3A8A] uppercase">
                      Stage 3 · Unresolved Requirement Review
                    </p>
                    <h2 className="mt-1 font-serif text-2xl font-semibold text-[#0F172A]">
                      {necessity.engineeringReady ? 'Ready for Prompt Compilation' : 'Blocking Conditions Detected'}
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${
                      necessity.engineeringReady
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-rose-300 bg-rose-50 text-rose-900'
                    }`}
                  >
                    {necessity.engineeringReady ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {necessity.classification}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-800">
                  {getBlockingExplanation(necessity, graph)}
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-4">
                    <h3 className="font-mono text-[11px] font-semibold tracking-wider text-emerald-900 uppercase">
                      Confirmed ({confirmedNodes.length})
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs text-emerald-950">
                      {confirmedNodes.length === 0 && <li className="text-slate-600">None confirmed yet.</li>}
                      {confirmedNodes.map((n) => (
                        <li key={n.nodeId}>
                          <strong>{getNodeTitle(n)}:</strong> {n.value}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-4">
                    <h3 className="font-mono text-[11px] font-semibold tracking-wider text-amber-950 uppercase">
                      Requires Attention ({requiredOpenNodes.length + staleNodesList.length + unsupportedNodes.length})
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs text-amber-950">
                      {requiredOpenNodes.length + staleNodesList.length + unsupportedNodes.length === 0 && (
                        <li className="text-slate-700">No blocking or stale requirements remaining.</li>
                      )}
                      {requiredOpenNodes.map((n) => (
                        <li key={n.nodeId}>
                          <strong>[Required] {getNodeTitle(n)}:</strong> {n.status}
                        </li>
                      ))}
                      {staleNodesList.map((n) => (
                        <li key={n.nodeId}>
                          <strong>[Stale] {getNodeTitle(n)}:</strong> Reconfirmation required
                        </li>
                      ))}
                      {unsupportedNodes.map((n) => (
                        <li key={n.nodeId}>
                          <strong>[Capability Boundary] {getNodeTitle(n)}:</strong> Unsupported domain
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {optionalOpenNodes.length > 0 && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-white/80 p-4">
                    <h3 className="font-mono text-[11px] font-semibold tracking-wider text-slate-700 uppercase">
                      Optional Unresolved ({optionalOpenNodes.length})
                    </h3>
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      {optionalOpenNodes.map((n) => (
                        <li key={n.nodeId}>
                          <strong>{getNodeTitle(n)}:</strong> {n.value ?? 'Unselected'} ({n.status})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStage('confirm')}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Edit Requirements
                  </button>

                  <button
                    type="button"
                    disabled={!necessity.engineeringReady}
                    onClick={handleCompilePrompt}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
                      necessity.engineeringReady
                        ? 'bg-[#0F172A] text-white hover:bg-[#1E3A8A]'
                        : 'cursor-not-allowed border border-slate-300 bg-slate-200/80 text-slate-500'
                    }`}
                  >
                    Compile prompt
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 5 — PROMPT COMPILATION & EXPORT */}
            {stage === 'compile' && (
              <div className="rounded-2xl border border-white/85 bg-white/78 p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-xl">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-200/90 pb-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[#1E3A8A] uppercase">
                      Stage 4 · Deterministic Prompt &amp; Export
                    </p>
                    <h2 className="mt-1 font-serif text-2xl font-semibold text-[#0F172A]">
                      Compiled Engineering Specification
                    </h2>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!necessity.engineeringReady}
                      onClick={handleCompilePrompt}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
                        necessity.engineeringReady
                          ? 'bg-[#0F172A] text-white hover:bg-[#1E3A8A]'
                          : 'cursor-not-allowed bg-slate-200 text-slate-500'
                      }`}
                    >
                      Compile prompt
                    </button>
                    <button
                      type="button"
                      disabled={!compiledPrompt || compiledStale}
                      onClick={handleCopyPrompt}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                        compiledPrompt && !compiledStale
                          ? 'border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50'
                          : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                      }`}
                    >
                      {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedPrompt ? 'Copied' : 'Copy prompt'}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export project JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportError(null);
                        setShowImportModal(true);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Import project JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setStage('confirm')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      Edit requirements
                    </button>
                    <button
                      type="button"
                      onClick={handleResetProject}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50"
                    >
                      Reset project
                    </button>
                  </div>
                </div>

                {!necessity.engineeringReady && (
                  <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50/90 p-4 text-xs text-rose-950">
                    <strong>Compilation blocked ({necessity.classification}):</strong>{' '}
                    {getBlockingExplanation(necessity, graph)}
                  </div>
                )}

                {compiledPrompt ? (
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                      <span>Compiler: {compiledPrompt.compilerVersion ?? 'cycle01-v1'}</span>
                      <span>
                        Status:{' '}
                        <strong className={compiledStale ? 'text-amber-800' : 'text-emerald-800'}>
                          {compiledStale ? 'STALE OUTPUT (recompile required)' : compiledPrompt.classification}
                        </strong>
                      </span>
                    </div>
                    <pre className="max-h-[420px] overflow-auto rounded-xl border border-slate-200 bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">
                      {compiledPrompt.markdown}
                    </pre>
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-xs text-slate-700">
                    {necessity.engineeringReady
                      ? 'Click "Compile prompt" above to generate the deterministic engineering specification.'
                      : 'Resolve all required items in Readiness Review before compiling a current specification.'}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quiet footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center justify-between gap-2 px-6 pb-6 text-center text-[11px] font-medium text-[#0F172A]/80 sm:flex-row">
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
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xl rounded-2xl border border-white/85 bg-white/95 p-6 text-[#0F172A] shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="import-json-title" className="flex items-center gap-2 font-serif text-xl font-semibold">
                  <FileJson className="h-5 w-5 text-[#1E3A8A]" />
                  Import Project JSON
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Validated strictly by the Intent Compiler schema, dependency, cycle, and capability-boundary gates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close import modal"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <label htmlFor="import-file-input" className="block text-xs font-medium text-slate-700">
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
                className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-[#0F172A] focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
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
