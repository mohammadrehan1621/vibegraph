import { ShieldAlert } from 'lucide-react';
import { ContactDesk } from '../components/ContactDesk';

interface ContactPageProps {
  onOpenPrivacy: () => void;
}

export function ContactPage({ onOpenPrivacy }: ContactPageProps) {
  return (
    <div className="w-full bg-[#F5F2EE] text-[#050507]">
      <div className="mx-auto max-w-4xl space-y-8 px-6 py-14">
        <div className="border-b border-[#E5E0D8] pb-8">
          <p className="font-mono text-xs font-medium tracking-[0.2em] text-[#A64400] uppercase">
            VibeGraph · RQL Desk Bridge
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold text-[#050507]">ContactDesk</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#524B44]">
            Submit general, support, bug-report, academic, or commercial licensing inquiries for VibeGraph —
            Generation I Final Public Edition. Inquiries are stored in VibeGraph&rsquo;s dedicated database (
            <code className="rounded bg-[#E5E0D8] px-1 text-[#050507]">rql-vibegraph-prod-db</code>) and routed to
            RQL Desk.
          </p>
        </div>

        {/* Dedicated protected security vulnerability reporting pathway */}
        <aside
          aria-label="Security vulnerability reporting"
          className="rounded-2xl border border-[#CC5500]/35 bg-[#FFF7ED] p-5 text-sm text-[#050507]"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#CC5500]" aria-hidden="true" />
            <div>
              <h2 className="font-serif text-base font-semibold text-[#050507]">
                Protected Security Vulnerability Reporting
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#524B44]">
                Do <strong>not</strong> submit confidential security vulnerabilities, exploits, credentials, or
                zero-day reports through the public ContactDesk form below. Use the dedicated disclosure channel
                listed in{' '}
                <a
                  href="/.well-known/security.txt"
                  className="font-semibold text-[#A64400] underline underline-offset-2"
                >
                  /.well-known/security.txt
                </a>{' '}
                or email{' '}
                <a
                  href="mailto:support@rehanquantlab.com?subject=%5BSECURITY%20DISCLOSURE%5D%20VibeGraph"
                  className="font-semibold text-[#A64400] underline underline-offset-2"
                >
                  support@rehanquantlab.com
                </a>{' '}
                with subject prefix <code>[SECURITY DISCLOSURE]</code>.
              </p>
            </div>
          </div>
        </aside>

        <ContactDesk onOpenPrivacy={onOpenPrivacy} />
      </div>
    </div>
  );
}
