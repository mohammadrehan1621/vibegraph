import { useMemo } from 'react';
import { FileText, Scale, ShieldCheck } from 'lucide-react';
import { pickRandomBgVideo } from '../utils/bgVideo';

export type LegalTab = 'license' | 'privacy' | 'terms';

interface LegalPageProps {
  tab: LegalTab;
  onChangeTab: (tab: LegalTab) => void;
}

export function LegalPage({ tab, onChangeTab }: LegalPageProps) {
  const bgVideo = useMemo(() => pickRandomBgVideo(), []);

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
      <div className="pointer-events-none fixed inset-0 bg-[#0a0a0f]/40" />

      <div className="relative z-10 mx-auto max-w-4xl px-6 py-12 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="font-mono text-xs tracking-widest text-amber-400 uppercase">
              VibeGraph · Rehan Quant Lab (Patna, Bihar, India)
            </p>
            <h1 className="mt-2 text-3xl font-bold text-white">
              {tab === 'license' && 'License (AGPLv3 + Commercial)'}
              {tab === 'privacy' && 'Privacy Policy (DPDP & GDPR)'}
              {tab === 'terms' && 'Terms & Conditions'}
            </h1>
          </div>
          <div className="flex gap-2">
            {(
              [
                { id: 'license', label: 'License', icon: Scale },
                { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
                { id: 'terms', label: 'Terms', icon: FileText },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === id
                    ? 'bg-violet-600 text-white'
                    : 'border border-white/15 bg-[#0a0a0f]/25 text-zinc-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6 rounded-2xl border border-white/10 bg-[#0a0a0f]/25 p-6 text-sm leading-relaxed text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
          {tab === 'license' && (
            <>
              <section>
                <h2 className="text-base font-semibold text-white">1. Dual-License Structure</h2>
                <p className="mt-2">
                  VibeGraph (including the Web Studio and <code className="text-zinc-100">vibegraph-mcp</code>)
                  is dual-licensed under the <strong>GNU Affero General Public License v3.0 (AGPLv3)</strong> and
                  a separate <strong>Commercial License</strong> issued by Rehan Quant Lab.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">2. Open-Source Rights &amp; Network Copyleft</h2>
                <p className="mt-2">
                  You may freely use, study, modify, and self-host VibeGraph under AGPLv3. However, if you
                  modify VibeGraph or embed it into a hosted SaaS, internal platform, or commercial developer
                  product accessed over a network, <strong>Section 13 of AGPLv3</strong> requires you to release
                  your complete corresponding source code under AGPLv3—unless you hold a Commercial License.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">3. Commercial Licensing &amp; Trademarks</h2>
                <p className="mt-2">
                  Enterprises wishing to integrate VibeGraph into proprietary, closed-source workflows without
                  AGPLv3 disclosure obligations must obtain a written Commercial License. The names{' '}
                  <em>VibeGraph</em> and <em>Rehan Quant Lab</em> remain protected trademarks.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">4. Disclaimer of Warranty</h2>
                <p className="mt-2">
                  THE SOFTWARE IS PROVIDED &ldquo;AS IS&rdquo;, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
                  INCLUDING BUT NOT LIMITED TO MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR
                  NON-INFRINGEMENT.
                </p>
              </section>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <section>
                <h2 className="text-base font-semibold text-white">1. Zero-Tracking Architecture</h2>
                <p className="mt-2">
                  VibeGraph Web Studio runs <strong>100% client-side</strong> in your browser. Your node graphs,
                  project names, custom rules, and exported <code className="text-zinc-100">.zip</code> bundles
                  never leave your device.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">2. Local Storage &amp; Session State</h2>
                <p className="mt-2">
                  We use <code className="text-zinc-100">sessionStorage</code> strictly to rotate background
                  videos without repetition. We do not use advertising cookies, third-party analytics, or
                  behavioral trackers.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">3. Infrastructure &amp; Local MCP</h2>
                <p className="mt-2">
                  Static assets are served via Cloudflare Workers/Pages and Cloudflare R2, which may process
                  transient edge IP logs for DDoS protection. <code className="text-zinc-100">vibegraph-mcp</code>{' '}
                  runs locally over stdio on your machine and never transmits source code externally.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">4. DPDP Act &amp; GDPR Rights</h2>
                <p className="mt-2">
                  In accordance with India&rsquo;s Digital Personal Data Protection (DPDP) Act and GDPR, you have
                  the right to access, correct, or request erasure of any personal data. Because we collect no
                  personal accounts, clearing your browser storage removes all local state.
                </p>
              </section>
            </>
          )}

          {tab === 'terms' && (
            <>
              <section>
                <h2 className="text-base font-semibold text-white">1. Acceptance &amp; Scope</h2>
                <p className="mt-2">
                  By accessing <code className="text-zinc-100">vibegraph.rehanquantlab.com</code> or using{' '}
                  <code className="text-zinc-100">vibegraph-mcp</code>, you agree to these Terms &amp; Conditions
                  and the applicable AGPLv3 or Commercial License.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">2. Developer Responsibility &amp; AI Outputs</h2>
                <p className="mt-2">
                  VibeGraph compiles architectural rulebooks and executes local build/audit gates. You remain
                  solely responsible for reviewing all AI-generated code, security configurations, and
                  production deployments before releasing software to end users.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">3. Limitation of Liability</h2>
                <p className="mt-2">
                  To the maximum extent permitted by law, Rehan Quant Lab and its contributors shall not be
                  liable for any indirect, incidental, special, or consequential damages, loss of data, or
                  business interruption arising from the use of VibeGraph or <code className="text-zinc-100">vibegraph-mcp</code>.
                </p>
              </section>
              <section>
                <h2 className="text-base font-semibold text-white">4. Governing Law</h2>
                <p className="mt-2">
                  These Terms are governed by the laws of India, with exclusive jurisdiction in the courts of
                  Patna, Bihar, India.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
