export function StudioPage() {
  return (
    <div
      className="min-h-screen pt-24 pb-12 text-[#0F172A]"
      style={{
        background:
          'radial-gradient(circle at 20% 15%, rgba(255,255,255,0.95) 0%, transparent 45%), radial-gradient(circle at 80% 25%, rgba(255,255,255,0.85) 0%, transparent 50%), linear-gradient(180deg, #93C5FD 0%, #DBEAFE 42%, #F8FAFC 100%)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="rounded-xl border border-white/70 bg-white/75 p-6 shadow-sm backdrop-blur-md">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="font-mono text-[11px] tracking-[0.2em] text-[#1E3A8A] uppercase">
                VibeGraph · Public Alpha v0.1.2
              </p>
              <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-[#0F172A]">
                Intent Studio
              </h1>
              <p className="mt-1 text-xs text-[#334155]">
                Deterministic intent-to-pipeline compiler. Alpha notice: runs locally in-browser; cloud persistence and multi-agent live sync are not enabled in Public Alpha.
              </p>
            </div>
            <a
              href="/studio/index.html"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-md border border-[#1E3A8A]/30 bg-[#1E3A8A] px-4 py-2 font-mono text-[11px] tracking-wider text-white uppercase transition-colors hover:bg-[#1E40AF]"
            >
              Open Fullscreen Studio
            </a>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border border-white/80 bg-white/85 shadow-lg backdrop-blur-md">
          <iframe
            src="/studio/index.html"
            title="VibeGraph Intent Studio Public Alpha v0.1.2"
            className="h-[78vh] min-h-[600px] w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
