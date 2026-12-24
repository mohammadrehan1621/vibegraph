import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react';

const DRAFT_KEY = 'rql_vibegraph_contact_draft_v1';
const TURNSTILE_SITE_KEY = '0x4AAAAAAG99QXDabTchc-IG';
const PRIVACY_VERSION = '2026-12-24';

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement | string, params: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

interface OptionItem {
  id: string;
  label: string;
  hint: string;
}

const STEP1_CATEGORIES: readonly OptionItem[] = [
  { id: 'general', label: 'General inquiries', hint: 'Questions about VibeGraph Generation I or RQL' },
  { id: 'install_support', label: 'Installation and technical support', hint: 'MCP setup, Antigravity plugin, or Intent Studio usage' },
  { id: 'bug_report', label: 'Bug reports', hint: 'Reproducible defects in vibegraph-mcp@0.3.2 or website' },
  { id: 'feature_suggestion', label: 'Feature suggestions', hint: 'Workflow ideas for responsible maintenance or future study' },
  { id: 'research_academic', label: 'Research and academic collaboration', hint: 'Empirical studies, citations, or joint evaluation' },
  { id: 'commercial_licensing', label: 'Commercial licensing inquiries', hint: 'Dual-licensing outside AGPL-3.0-or-later copyleft' },
  { id: 'other', label: 'Other inquiries', hint: 'Any topic not covered above' },
];

const AREAS_BY_CATEGORY: Record<string, readonly string[]> = {
  general: ['Generation I Release', 'Documentation & Discovery', 'RQL Ecosystem'],
  install_support: ['vibegraph-mcp@0.3.2', 'Antigravity Plugin 1.2.0', 'Intent Studio 0.2.0', 'Windows / CLI'],
  bug_report: ['MCP Server Tooling', 'Pipeline Studio Canvas', 'Exported Rules (.zip)', 'Website / Accessibility'],
  feature_suggestion: ['CW/ACW Pipelines', 'Governance Contracts', 'MCP Integrations', 'Documentation'],
  research_academic: ['Empirical Evidence Taxonomy', 'Reproducibility Study', 'Academic Citation'],
  commercial_licensing: ['Closed-Source Embedding', 'Enterprise Dual-License', 'Custom Terms'],
  other: ['General Correspondence', 'Other Topic'],
};

const HELP_OPTIONS: readonly string[] = [
  'I need help installing or configuring VibeGraph.',
  'I want to report a non-security bug.',
  'I want to suggest an improvement or workflow.',
  'I want to discuss research or academic collaboration.',
  'I want to inquire about commercial licensing.',
  'Other / Custom request.',
];

interface DraftState {
  step: number;
  categories: string[];
  customInquiry: string;
  areas: string[];
  customArea: string;
  helpChoices: string[];
  customHelp: string;
  name: string;
  email: string;
  organisation: string;
  message: string;
}

const INITIAL_DRAFT: DraftState = {
  step: 1,
  categories: [],
  customInquiry: '',
  areas: [],
  customArea: '',
  helpChoices: [],
  customHelp: '',
  name: '',
  email: '',
  organisation: '',
  message: '',
};

const STEP_LABELS = ['Topic', 'Areas', 'Help', 'Contact', 'Review'] as const;

interface ContactDeskProps {
  onOpenPrivacy?: () => void;
}

export function ContactDesk({ onOpenPrivacy }: ContactDeskProps) {
  const [draft, setDraft] = useState<DraftState>(() => {
    if (typeof window === 'undefined') return INITIAL_DRAFT;
    try {
      const saved = window.sessionStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DraftState>;
        return { ...INITIAL_DRAFT, ...parsed, step: Math.min(5, Math.max(1, Number(parsed.step) || 1)) };
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_DRAFT;
  });

  const [consent, setConsent] = useState(false); // Never preselected
  const [error, setError] = useState('');
  const [submitState, setSubmitState] = useState<'idle' | 'submitting' | 'accepted' | 'error'>('idle');
  const [submitError, setSubmitError] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileState, setTurnstileState] = useState<'idle' | 'loading' | 'ready' | 'verified' | 'error' | 'expired'>('idle');
  const [turnstileWidgetId, setTurnstileWidgetId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ referenceId?: string; ackStatus?: string; duplicate?: boolean } | null>(null);

  // Persist draft in sessionStorage (excluding consent & secrets)
  useEffect(() => {
    if (typeof window === 'undefined' || submitState === 'accepted') return;
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota errors
    }
  }, [draft, submitState]);

  // Mount Cloudflare Turnstile explicitly on Step 5
  useEffect(() => {
    if (draft.step !== 5 || typeof window === 'undefined' || submitState === 'accepted') {
      setTurnstileWidgetId(null);
      setTurnstileToken('');
      setTurnstileState('idle');
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;
    setTurnstileState('loading');

    const tryRender = () => {
      if (cancelled) return true;
      const container = document.getElementById('vg-turnstile-slot');
      if (!container || !window.turnstile) return false;
      if (container.dataset.rendered === '1') return true;
      container.dataset.rendered = '1';
      try {
        const wid = window.turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          action: 'vibegraph_contact',
          callback: (token: string) => {
            if (cancelled) return;
            setTurnstileToken(token);
            setTurnstileState('verified');
            setError('');
          },
          'expired-callback': () => {
            if (cancelled) return;
            setTurnstileToken('');
            setTurnstileState('expired');
          },
          'error-callback': () => {
            if (cancelled) return;
            setTurnstileToken('');
            setTurnstileState('error');
          },
        });
        setTurnstileWidgetId(wid);
        setTurnstileState('ready');
      } catch {
        delete container.dataset.rendered;
        setTurnstileState('error');
      }
      return true;
    };

    if (!document.getElementById('cf-turnstile-script')) {
      const script = document.createElement('script');
      script.id = 'cf-turnstile-script';
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.addEventListener('load', () => { tryRender(); }, { once: true });
      script.addEventListener('error', () => { if (!cancelled) setTurnstileState('error'); }, { once: true });
      document.head.appendChild(script);
    }

    if (!tryRender()) {
      let attempts = 0;
      pollTimer = window.setInterval(() => {
        attempts++;
        if (tryRender() || attempts > 50) {
          if (pollTimer !== null) window.clearInterval(pollTimer);
          if (attempts > 50 && !cancelled && !document.getElementById('vg-turnstile-slot')?.dataset?.rendered) {
            setTurnstileState('error');
          }
        }
      }, 150);
    }

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [draft.step, submitState]);

  const toggleItem = (field: 'categories' | 'areas' | 'helpChoices', value: string) => {
    setError('');
    setDraft((prev) => {
      const list = prev[field];
      const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const availableAreas = Array.from(
    new Set(
      (draft.categories.length ? draft.categories : ['general']).flatMap((cat) => AREAS_BY_CATEGORY[cat] ?? [])
    )
  );

  const validateStep = (step: number): string => {
    if (step === 1 && draft.categories.length === 0 && !draft.customInquiry.trim()) {
      return 'Select at least one inquiry category or enter a custom inquiry topic.';
    }
    if (step === 2 && draft.areas.length === 0 && !draft.customArea.trim()) {
      return 'Select at least one relevant area or specify a custom area.';
    }
    if (step === 3 && draft.helpChoices.length === 0 && !draft.customHelp.trim()) {
      return 'Select how we can help or describe your request.';
    }
    if (step === 4) {
      if (!draft.name.trim()) return 'Please enter your name.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) return 'Please enter a valid email address.';
    }
    if (step === 5) {
      if (!consent) return 'Please confirm the Privacy Policy & DPDP consent checkbox to submit.';
      if (!turnstileToken) return 'Please complete the human verification challenge before submitting.';
    }
    return '';
  };

  const goNext = () => {
    const err = validateStep(draft.step);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setDraft((prev) => ({ ...prev, step: Math.min(5, prev.step + 1) }));
  };

  const goBack = () => {
    setError('');
    setDraft((prev) => ({ ...prev, step: Math.max(1, prev.step - 1) }));
  };

  const clearDraft = () => {
    setDraft(INITIAL_DRAFT);
    setConsent(false);
    setError('');
    setSubmitError('');
    setSubmitState('idle');
    setReceipt(null);
    setTurnstileToken('');
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
    }
  };

  const retryTurnstile = () => {
    setError('');
    setTurnstileToken('');
    if (window.turnstile && turnstileWidgetId) {
      try {
        setTurnstileState('loading');
        window.turnstile.reset(turnstileWidgetId);
        return;
      } catch {
        // fall through
      }
    }
    const slot = document.getElementById('vg-turnstile-slot');
    if (slot) {
      delete slot.dataset.rendered;
      slot.innerHTML = '';
    }
    setTurnstileState('error');
  };

  const handleSubmit = async () => {
    const err = validateStep(5);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setSubmitError('');
    setSubmitState('submitting');

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categories: draft.categories,
          customInquiry: draft.customInquiry,
          areas: draft.areas,
          customArea: draft.customArea,
          helpChoices: draft.helpChoices,
          customHelp: draft.customHelp,
          name: draft.name,
          email: draft.email,
          organisation: draft.organisation,
          message: draft.message,
          consent: true,
          privacyNoticeVersion: PRIVACY_VERSION,
          website: honeypot,
          turnstileToken,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        referenceId?: string;
        ackStatus?: string;
        duplicate?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setSubmitState('error');
        setSubmitError(data.error || `Submission failed (HTTP ${res.status}). Please retry.`);
        if (window.turnstile && turnstileWidgetId) {
          try { window.turnstile.reset(turnstileWidgetId); } catch { /* ignore */ }
        }
        setTurnstileToken('');
        return;
      }
      setReceipt({
        referenceId: data.referenceId,
        ackStatus: data.ackStatus,
        duplicate: data.duplicate,
      });
      setSubmitState('accepted');
      if (typeof window !== 'undefined') {
        try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      }
    } catch {
      setSubmitState('error');
      setSubmitError('Network error while contacting /api/contact. Your draft is preserved.');
    }
  };

  if (submitState === 'accepted' && receipt) {
    return (
      <div className="rounded-2xl border border-[#047857]/30 bg-[#ECFDF5] p-8 text-[#050507]">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#047857]" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#050507]">
              {receipt.duplicate ? 'Inquiry Already Recorded' : 'Inquiry Recorded by Server'}
            </h2>
            <p className="mt-2 text-sm text-[#050507]">
              Reference ID:{' '}
              <code className="rounded bg-white px-2 py-0.5 font-mono text-sm font-bold text-[#047857]">
                {receipt.referenceId}
              </code>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-[#524B44]">
              {receipt.ackStatus === 'sent'
                ? 'An acknowledgment email was dispatched via our governed email relay (inbox delivery is separately confirmed).'
                : 'Your inquiry and DPDP consent are persisted in VibeGraph’s dedicated D1 database and queued for RQL Desk review. Automated external email acknowledgments are currently restricted pending outbound relay qualification.'}
            </p>
            <button
              type="button"
              onClick={clearDraft}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#050507] px-4 py-2 font-mono text-xs font-semibold text-[#F5F2EE] hover:bg-[#CC5500]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Submit Another Inquiry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 sm:p-8">
      {/* Stepper */}
      <ol aria-label="ContactDesk progress" className="mb-8 flex flex-wrap items-center gap-2 border-b border-[#E5E0D8] pb-5">
        {STEP_LABELS.map((label, idx) => {
          const stepNum = idx + 1;
          const isActive = draft.step === stepNum;
          const isDone = draft.step > stepNum;
          return (
            <li key={label} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (stepNum < draft.step) setDraft((prev) => ({ ...prev, step: stepNum }));
                }}
                aria-current={isActive ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#050507] text-[#F5F2EE]'
                    : isDone
                      ? 'bg-[#CC5500]/15 text-[#A64400]'
                      : 'bg-[#F5F2EE] text-[#524B44]'
                }`}
              >
                <span>{stepNum}</span>
                <span>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Passive honeypot field (hidden from legitimate users & assistive tech) */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="vg-website-field">Leave this field empty</label>
        <input
          id="vg-website-field"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {/* Step 1 */}
      {draft.step === 1 && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#050507]">1. Select Inquiry Topics</h2>
          <p className="text-sm text-[#524B44]">Choose one or more categories for your VibeGraph inquiry.</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {STEP1_CATEGORIES.map((item) => {
              const selected = draft.categories.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  onClick={() => toggleItem('categories', item.id)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? 'border-[#CC5500] bg-[#CC5500]/10 text-[#050507]'
                      : 'border-[#D6CFC5] bg-[#F5F2EE] text-[#050507] hover:border-[#050507]/40'
                  }`}
                >
                  <div className="text-sm font-semibold">{item.label}</div>
                  <div className="mt-1 text-xs text-[#524B44]">{item.hint}</div>
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="vg-custom-inquiry" className="block text-xs font-semibold text-[#050507]">
              Custom inquiry topic (optional)
            </label>
            <input
              id="vg-custom-inquiry"
              type="text"
              maxLength={200}
              value={draft.customInquiry}
              onChange={(e) => setDraft((prev) => ({ ...prev, customInquiry: e.target.value }))}
              placeholder="Briefly describe your topic..."
              className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Step 2 */}
      {draft.step === 2 && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#050507]">2. Relevant Areas</h2>
          <p className="text-sm text-[#524B44]">Select the VibeGraph components or topics involved.</p>
          <div className="flex flex-wrap gap-2">
            {availableAreas.map((area) => {
              const selected = draft.areas.includes(area);
              return (
                <button
                  key={area}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  onClick={() => toggleItem('areas', area)}
                  className={`rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-[#CC5500] bg-[#CC5500] text-white'
                      : 'border-[#D6CFC5] bg-[#F5F2EE] text-[#050507] hover:border-[#050507]/40'
                  }`}
                >
                  {area}
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="vg-custom-area" className="block text-xs font-semibold text-[#050507]">
              Other component or area (optional)
            </label>
            <input
              id="vg-custom-area"
              type="text"
              maxLength={200}
              value={draft.customArea}
              onChange={(e) => setDraft((prev) => ({ ...prev, customArea: e.target.value }))}
              placeholder="e.g. specific MCP tool name..."
              className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Step 3 */}
      {draft.step === 3 && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#050507]">3. How Can We Help?</h2>
          <div className="space-y-2">
            {HELP_OPTIONS.map((opt) => {
              const selected = draft.helpChoices.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  onClick={() => toggleItem('helpChoices', opt)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                    selected
                      ? 'border-[#CC5500] bg-[#CC5500]/10 font-medium text-[#050507]'
                      : 'border-[#D6CFC5] bg-[#F5F2EE] text-[#050507] hover:border-[#050507]/40'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 shrink-0 rounded border ${
                      selected ? 'border-[#CC5500] bg-[#CC5500]' : 'border-[#524B44]/50 bg-white'
                    }`}
                  />
                  {opt}
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="vg-custom-help" className="block text-xs font-semibold text-[#050507]">
              Custom request details (optional)
            </label>
            <input
              id="vg-custom-help"
              type="text"
              maxLength={300}
              value={draft.customHelp}
              onChange={(e) => setDraft((prev) => ({ ...prev, customHelp: e.target.value }))}
              placeholder="Summarize what you need..."
              className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Step 4 */}
      {draft.step === 4 && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#050507]">4. Contact Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="vg-name" className="block text-xs font-semibold text-[#050507]">
                Full name *
              </label>
              <input
                id="vg-name"
                type="text"
                required
                maxLength={120}
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="vg-email" className="block text-xs font-semibold text-[#050507]">
                Email address *
              </label>
              <input
                id="vg-email"
                type="email"
                required
                maxLength={200}
                value={draft.email}
                onChange={(e) => setDraft((prev) => ({ ...prev, email: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label htmlFor="vg-org" className="block text-xs font-semibold text-[#050507]">
              Organisation / Institution (optional)
            </label>
            <input
              id="vg-org"
              type="text"
              maxLength={160}
              value={draft.organisation}
              onChange={(e) => setDraft((prev) => ({ ...prev, organisation: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="vg-message" className="block text-xs font-semibold text-[#050507]">
              Message (do not include passwords, secrets, or confidential vulnerability details)
            </label>
            <textarea
              id="vg-message"
              rows={4}
              maxLength={4000}
              value={draft.message}
              onChange={(e) => setDraft((prev) => ({ ...prev, message: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-[#D6CFC5] bg-white px-3 py-2 text-sm text-[#050507] focus:border-[#CC5500] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Step 5 */}
      {draft.step === 5 && (
        <div className="space-y-5">
          <h2 className="font-serif text-2xl font-semibold text-[#050507]">5. Review, Verify &amp; Consent</h2>
          <dl className="space-y-2 rounded-xl border border-[#E5E0D8] bg-[#F5F2EE] p-4 text-xs text-[#050507]">
            <div>
              <dt className="font-mono font-semibold text-[#A64400] uppercase">Topics</dt>
              <dd className="mt-0.5">{[...draft.categories, draft.customInquiry].filter(Boolean).join(', ')}</dd>
            </div>
            <div>
              <dt className="font-mono font-semibold text-[#A64400] uppercase">Areas</dt>
              <dd className="mt-0.5">{[...draft.areas, draft.customArea].filter(Boolean).join(', ')}</dd>
            </div>
            <div>
              <dt className="font-mono font-semibold text-[#A64400] uppercase">Help</dt>
              <dd className="mt-0.5">{[...draft.helpChoices, draft.customHelp].filter(Boolean).join(', ')}</dd>
            </div>
            <div>
              <dt className="font-mono font-semibold text-[#A64400] uppercase">Contact</dt>
              <dd className="mt-0.5">
                {draft.name} · {draft.email}
                {draft.organisation ? ` (${draft.organisation})` : ''}
              </dd>
            </div>
          </dl>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#D6CFC5] bg-white p-4 text-xs leading-relaxed text-[#050507]">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                setError('');
              }}
              className="mt-0.5 h-4 w-4 accent-[#CC5500]"
            />
            <span>
              I have read the{' '}
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="font-semibold text-[#A64400] underline underline-offset-2"
              >
                Privacy Policy
              </button>{' '}
              and consent to Rehan Quant Lab recording and processing the personal data provided here in
              VibeGraph&rsquo;s dedicated database solely to respond to this inquiry, in accordance with India&rsquo;s
              DPDP Act 2023. (Notice version: <code>{PRIVACY_VERSION}</code>)
            </span>
          </label>

          {/* Cloudflare Turnstile slot */}
          <div className="rounded-xl border border-[#E5E0D8] bg-[#F5F2EE] p-4">
            <div id="vg-turnstile-slot" />
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#524B44]">
              <span>
                Verification status: <strong className="text-[#050507]">{turnstileState}</strong>
              </span>
              {(turnstileState === 'error' || turnstileState === 'expired') && (
                <button
                  type="button"
                  onClick={retryTurnstile}
                  className="font-semibold text-[#A64400] underline"
                >
                  Retry verification
                </button>
              )}
            </div>
          </div>

          {submitError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#991B1B]/30 bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}
        </div>
      )}

      {/* Inline validation error */}
      {error && (
        <p role="alert" className="mt-4 text-xs font-medium text-[#991B1B]">
          {error}
        </p>
      )}

      {/* Navigation bar */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D8] pt-5">
        <div className="flex items-center gap-3">
          {draft.step > 1 && (
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC5] bg-white px-4 py-2 text-xs font-medium text-[#050507] hover:border-[#050507]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>
          )}
          <button
            type="button"
            onClick={clearDraft}
            className="text-xs text-[#524B44] underline underline-offset-2 hover:text-[#991B1B]"
          >
            Clear draft
          </button>
        </div>

        {draft.step < 5 ? (
          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#050507] px-5 py-2.5 font-mono text-xs font-semibold text-[#F5F2EE] uppercase hover:bg-[#CC5500]"
          >
            Continue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitState === 'submitting'}
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#CC5500] px-6 py-2.5 font-mono text-xs font-semibold text-white uppercase hover:bg-[#A64400] disabled:opacity-60"
          >
            {submitState === 'submitting' ? 'Submitting…' : 'Submit Inquiry'}
          </button>
        )}
      </div>
    </div>
  );
}
