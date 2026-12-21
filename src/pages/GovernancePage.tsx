import { useCallback, useEffect, useState } from 'react';

interface GovernancePageProps {
  apiBase?: string;
}

export function GovernancePage({ apiBase: propApiBase = '' }: GovernancePageProps) {
  const apiBase = propApiBase || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('apiBase') || '' : '');
  const [status, setStatus] = useState<any>(null);
  const [coverageStatus, setCoverageStatus] = useState<any>(null);
  const [authStatus, setAuthStatus] = useState<any>(null);
  const [recoveryStatus, setRecoveryStatus] = useState<any>(null);
  const [indAuthStatus, setIndAuthStatus] = useState<any>(null);
  const [recursiveStatus, setRecursiveStatus] = useState<any>(null);
  const [log, setLog] = useState<string>('');
  const [projectId, setProjectId] = useState('portfolio-site');
  const [initialIntent, setInitialIntent] = useState('Build deterministic portfolio website');
  const [reqId, setReqId] = useState('REQ-HERO-1');
  const [reqTitle, setReqTitle] = useState('Portfolio Hero');
  const [reqDesc, setReqDesc] = useState('Render semantic <main> hero section');
  const [revDesc, setRevDesc] = useState('Build deterministic portfolio website with dark-mode support using prefers-color-scheme: dark.');
  const [scriptPath, setScriptPath] = useState('');
  const [actor, setActor] = useState('Mohammad Rehan');
  const [exportedJson, setExportedJson] = useState('');

  const refreshStatus = useCallback(async () => {
    try {
      const [res, covRes, authRes, recRes, indRes, regRes] = await Promise.all([
        fetch(`${apiBase}/api/status`),
        fetch(`${apiBase}/api/coverage-status`),
        fetch(`${apiBase}/api/auth-status`),
        fetch(`${apiBase}/api/recovery-status`),
        fetch(`${apiBase}/api/independent-authority-status`),
        fetch(`${apiBase}/api/recursive-governance-status`),
      ]);
      const [data, covData, authData, recData, indData, regData] = await Promise.all([res.json(), covRes.json(), authRes.json(), recRes.json(), indRes.json(), regRes.json()]);
      setStatus(data);
      setCoverageStatus(covData);
      setAuthStatus(authData);
      setRecoveryStatus(recData);
      setIndAuthStatus(indData);
      setRecursiveStatus(regData);
    } catch (err: any) {
      setLog(`Status error: ${err?.message || err}`);
    }
  }, [apiBase]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  async function callApi(endpoint: string, body?: unknown) {
    try {
      const res = await fetch(`${apiBase}${endpoint}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      setLog(JSON.stringify(data, null, 2));
      if (endpoint === '/api/export') {
        setExportedJson(JSON.stringify(data));
      }
      await refreshStatus();
    } catch (err: any) {
      setLog(`API error (${endpoint}): ${err?.message || err}`);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100 p-6 md:p-10 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">VibeGraph Operational Governance</h1>
            <p className="text-xs text-zinc-400">Stage 3.2 Shared OperationalGovernanceService &amp; MCP/UI Integration</p>
          </div>
          <button
            data-testid="gov-refresh-btn"
            onClick={refreshStatus}
            className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-medium"
          >
            Refresh State
          </button>
        </header>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4 bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">1. Project &amp; Discovery</h2>
            <div className="grid grid-cols-1 gap-2">
              <input
                data-testid="gov-project-id"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder="Project ID"
                className="px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <input
                data-testid="gov-initial-intent"
                value={initialIntent}
                onChange={(e) => setInitialIntent(e.target.value)}
                placeholder="Initial Intent"
                className="px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <button
                data-testid="gov-init-btn"
                onClick={() => callApi('/api/init', { projectId, initialIntent })}
                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-sm font-medium"
              >
                Initialize Project
              </button>
            </div>

            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 pt-2">2. Requirement &amp; Confirmation</h2>
            <div className="grid grid-cols-1 gap-2">
              <input
                data-testid="gov-req-id"
                value={reqId}
                onChange={(e) => setReqId(e.target.value)}
                placeholder="Requirement ID"
                className="px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <input
                data-testid="gov-req-title"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="Requirement Title"
                className="px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <input
                data-testid="gov-req-desc"
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                placeholder="Requirement Description"
                className="px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <div className="flex gap-2">
                <button
                  data-testid="gov-define-req-btn"
                  onClick={() => callApi('/api/define-req', { id: reqId, title: reqTitle, spec: reqDesc })}
                  className="flex-1 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-sm font-medium"
                >
                  Define Requirement
                </button>
                <button
                  data-testid="gov-confirm-btn"
                  onClick={() => callApi('/api/confirm', { nodeId: 'req-objective' })}
                  className="flex-1 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-sm font-medium"
                >
                  Confirm Node
                </button>
              </div>
            </div>

            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 pt-2">3. Compile, Authorize &amp; Revise</h2>
            <div className="flex flex-wrap gap-2">
              <button
                data-testid="gov-compile-btn"
                onClick={() => callApi('/api/compile-bind', {
                  gateBindings: [{ gateId: 'G1', title: 'Node Version Check', command: 'node --version', mandatory: true, dependsOn: [], tool: 'run_gate_check' }],
                })}
                className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-sm font-medium"
              >
                Compile &amp; Bind
              </button>
              <button
                data-testid="gov-authorize-btn"
                onClick={() => callApi('/api/authorize', { operatorId: actor, scope: 'STAGE_3_2_OPERATIONAL', mode: 'SCRIPTED_DEMO' })}
                className="px-3 py-1.5 rounded bg-teal-600 hover:bg-teal-500 text-sm font-medium"
              >
                Authorize ({actor})
              </button>
              <button
                data-testid="gov-complete-btn"
                onClick={() => callApi('/api/complete', {})}
                className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-sm font-medium"
              >
                Evaluate Completion
              </button>
            </div>
            <div className="flex gap-2 pt-1">
              <input
                data-testid="gov-rev-desc"
                value={revDesc}
                onChange={(e) => setRevDesc(e.target.value)}
                placeholder="Revision description"
                className="flex-1 px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <button
                data-testid="gov-revise-btn"
                onClick={() => callApi('/api/revise', { unifiedReqId: reqId, discoveryNodeId: 'req-objective', newSpec: revDesc })}
                className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-sm font-medium"
              >
                Revise &amp; Invalidate
              </button>
            </div>

            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 pt-2">4. Acceptance &amp; Restoration</h2>
            <div className="flex gap-2">
              <input
                data-testid="gov-script-path"
                value={scriptPath}
                onChange={(e) => setScriptPath(e.target.value)}
                placeholder="Approved acceptance script path"
                className="flex-1 px-3 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-sm"
              />
              <button
                data-testid="gov-run-acceptance-btn"
                onClick={() => callApi('/api/run-acceptance', { scriptPath })}
                className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-sm font-medium"
              >
                Run Acceptance
              </button>
            </div>
            <div className="flex gap-2">
              <button
                data-testid="gov-export-btn"
                onClick={() => callApi('/api/export')}
                className="px-3 py-1.5 rounded bg-zinc-700 hover:bg-zinc-600 text-sm font-medium"
              >
                Export Record
              </button>
              <button
                data-testid="gov-restore-btn"
                onClick={() => exportedJson && callApi('/api/restore', { exportedRecord: JSON.parse(exportedJson) })}
                className="px-3 py-1.5 rounded bg-zinc-700 hover:bg-zinc-600 text-sm font-medium"
              >
                Restore Exported
              </button>
              <button
                data-testid="gov-package-evidence-btn"
                onClick={() => callApi('/api/package-evidence', {})}
                className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-sm font-medium"
              >
                Package &amp; Verify Evidence
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 mb-2">Authoritative State</h2>
              <pre data-testid="gov-status-json" className="text-xs text-emerald-300 bg-zinc-950 p-3 rounded overflow-auto max-h-72">
                {JSON.stringify(status, null, 2)}
              </pre>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 mb-2">Verification Coverage</h2>
              <pre data-testid="gov-coverage-json" className="text-xs text-cyan-300 bg-zinc-950 p-3 rounded overflow-auto max-h-48">
                {JSON.stringify(coverageStatus, null, 2)}
              </pre>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">Authenticated State</h2>
                <button
                  data-testid="btn-export-auth"
                  onClick={async () => {
                    const r = await fetch(`${apiBase}/api/export-authenticated`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                    const d = await r.json();
                    setLog(`exportAuthenticated: ${JSON.stringify(d, null, 2)}`);
                    await refreshStatus();
                  }}
                  className="px-2 py-1 text-xs bg-amber-700 hover:bg-amber-600 text-white rounded"
                >
                  Export Authenticated
                </button>
              </div>
              <pre data-testid="gov-auth-json" className="text-xs text-amber-300 bg-zinc-950 p-3 rounded overflow-auto max-h-48">
                {JSON.stringify(authStatus, null, 2)}
              </pre>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">Trusted Recovery</h2>
                <button
                  data-testid="btn-commit-checkpoint"
                  onClick={async () => {
                    const r = await fetch(`${apiBase}/api/commit-trusted-checkpoint`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ allowFirstInitialization: true }) });
                    const d = await r.json();
                    setLog(`commitTrustedCheckpoint: ${JSON.stringify(d, null, 2)}`);
                    await refreshStatus();
                  }}
                  className="px-2 py-1 text-xs bg-indigo-700 hover:bg-indigo-600 text-white rounded"
                >
                  Commit Checkpoint
                </button>
              </div>
              <pre data-testid="gov-recovery-json" className="text-xs text-indigo-300 bg-zinc-950 p-3 rounded overflow-auto max-h-48">
                {JSON.stringify(recoveryStatus, null, 2)}
              </pre>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">Independent Authority</h2>
                <button
                  data-testid="btn-request-challenge"
                  onClick={async () => {
                    const r = await fetch(`${apiBase}/api/request-auth-challenge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'AUTHORIZE_WORK', scope: 'GOVERNED_WORK' }) });
                    const d = await r.json();
                    setLog(`requestAuthorizationChallenge: ${JSON.stringify(d, null, 2)}`);
                    await refreshStatus();
                  }}
                  className="px-2 py-1 text-xs bg-rose-700 hover:bg-rose-600 text-white rounded"
                >
                  Request Challenge
                </button>
              </div>
              <pre data-testid="gov-ind-auth-json" className="text-xs text-rose-300 bg-zinc-950 p-3 rounded overflow-auto max-h-48">
                {JSON.stringify(indAuthStatus, null, 2)}
              </pre>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 mb-2">Recursive Governance (Eligible != Promoted)</h2>
              <pre data-testid="gov-recursive-json" className="text-xs text-violet-300 bg-zinc-950 p-3 rounded overflow-auto max-h-48">
                {JSON.stringify(recursiveStatus, null, 2)}
              </pre>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300 mb-2">Operation Output</h2>
              <pre data-testid="gov-op-log" className="text-xs text-zinc-300 bg-zinc-950 p-3 rounded overflow-auto max-h-60">
                {log || 'No operations executed yet.'}
              </pre>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
