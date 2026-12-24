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
    <div className="relative w-full bg-[#F5F2EE] text-[#050507]">
      <video
        data-testid="vg-bg-video-legal"
        data-video-src={bgVideo}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        src={bgVideo}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover opacity-40"
      />
      <div className="pointer-events-none fixed inset-0 z-0 bg-[#F5F2EE]/82" />
      <div className="relative z-10 mx-auto max-w-4xl space-y-8 px-6 py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0D8] pb-6">
          <div>
            <p className="font-mono text-xs font-medium tracking-widest text-[#A64400] uppercase">
              VibeGraph · Rehan Quant Lab (Patna, Bihar, India)
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-[#050507] sm:text-4xl">
              {tab === 'license' && 'License (AGPL-3.0-or-later + Commercial)'}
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
                    ? 'bg-[#050507] text-[#F5F2EE]'
                    : 'border border-[#D6CFC5] bg-[#FAF8F5] text-[#524B44] hover:text-[#050507]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6 rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-6 text-sm leading-relaxed text-[#524B44] sm:p-8">
          {tab === 'license' && (
            <>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">1. Dual-License Structure</h2>
                <p className="mt-2">
                  VibeGraph (including the Web Studio and <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">vibegraph-mcp@0.3.2</code>)
                  is dual-licensed under the <strong>GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)</strong> and
                  a separate <strong>Commercial License</strong> issued by Rehan Quant Lab.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">2. Open-Source Rights &amp; Network Copyleft</h2>
                <p className="mt-2">
                  You may freely use, study, modify, and self-host VibeGraph under AGPL-3.0-or-later. If you
                  modify VibeGraph or embed it into a hosted SaaS, internal platform, or commercial developer
                  product accessed over a network, <strong>Section 13 of AGPLv3</strong> requires you to release
                  your complete corresponding source code under AGPLv3—unless you hold a Commercial License.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">3. Commercial Licensing &amp; Trademarks</h2>
                <p className="mt-2">
                  Enterprises wishing to integrate VibeGraph into proprietary, closed-source workflows without
                  AGPLv3 disclosure obligations must obtain a written Commercial License. The names{' '}
                  <em>VibeGraph</em> and <em>Rehan Quant Lab</em> remain protected trademarks.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">4. Disclaimer of Warranty</h2>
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
                <h2 className="font-serif text-lg font-semibold text-[#050507]">1. Client-Side Studio &amp; Minimal Data</h2>
                <p className="mt-2">
                  VibeGraph Web Studio and Intent Studio execute <strong>client-side</strong> in your browser. Your
                  node graphs, project names, custom rules, and exported <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">.zip</code> bundles
                  are not uploaded to our servers. We do not use advertising cookies or behavioral trackers.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">2. ContactDesk Inquiries &amp; Consent</h2>
                <p className="mt-2">
                  When you voluntarily submit the five-step ContactDesk form, your inquiry, name, email address,
                  optional organisation, and explicit DPDP consent timestamp are recorded in VibeGraph&rsquo;s dedicated
                  Cloudflare D1 database (<code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">rql-vibegraph-prod-db</code>)
                  solely to respond to your correspondence. Draft progress stays locally in <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">sessionStorage</code> until submitted.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">3. Security Telemetry &amp; Infrastructure</h2>
                <p className="mt-2">
                  Cloudflare Workers, D1, and Turnstile protect the public endpoint from abuse. Rate-limit and
                  security event keys use keyed HMAC-SHA256 pseudonymization (not anonymous; raw IP addresses are
                  not written into telemetry). <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">vibegraph-mcp</code> runs
                  locally over stdio on your machine.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">4. Security Vulnerability Reports</h2>
                <p className="mt-2">
                  Do <strong>not</strong> submit confidential vulnerability reports through the public ContactDesk
                  form. Use the protected reporting channel documented in{' '}
                  <a href="/.well-known/security.txt" className="font-semibold text-[#A64400] underline underline-offset-2">
                    /.well-known/security.txt
                  </a>.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">5. DPDP Act 2023 &amp; GDPR Rights</h2>
                <p className="mt-2">
                  Under India&rsquo;s Digital Personal Data Protection (DPDP) Act 2023 and applicable laws, you may
                  request access, correction, withdrawal of consent, or erasure of your ContactDesk records by
                  contacting <a href="mailto:support@rehanquantlab.com" className="font-semibold text-[#A64400] underline underline-offset-2">support@rehanquantlab.com</a> with your inquiry reference ID.
                </p>
              </section>
            </>
          )}

          {tab === 'terms' && (
            <>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">1. Acceptance &amp; Scope</h2>
                <p className="mt-2">
                  By accessing <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">vibegraph.rehanquantlab.com</code> or using{' '}
                  <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">vibegraph-mcp</code>, you agree to these Terms &amp; Conditions
                  and the applicable AGPL-3.0-or-later or Commercial License.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">2. Developer Responsibility &amp; AI Outputs</h2>
                <p className="mt-2">
                  VibeGraph compiles architectural rulebooks and executes local build/audit gates. You remain
                  solely responsible for reviewing all AI-generated code, security configurations, and
                  production deployments before releasing software to end users.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">3. Limitation of Liability</h2>
                <p className="mt-2">
                  To the maximum extent permitted by law, Rehan Quant Lab and its contributors shall not be
                  liable for any indirect, incidental, special, or consequential damages, loss of data, or
                  business interruption arising from the use of VibeGraph or <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">vibegraph-mcp</code>.
                </p>
              </section>
              <section>
                <h2 className="font-serif text-lg font-semibold text-[#050507]">4. Governing Law</h2>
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
