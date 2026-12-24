import { useState, useEffect, useRef } from 'react';
import { Download, Upload, X, ZoomIn, ShieldCheck, Trash2, FileJson } from 'lucide-react';

interface EvidenceItem {
  id: string;
  src: string;
  title: string;
  timestamp: string;
  isCustom?: boolean;
}

const DEFAULT_EVIDENCE: EvidenceItem[] = [
  {
    id: 'ev-11',
    src: '/evidence/Screenshot 2026-12-08 142529.png',
    title: 'VibeGraph Gate Check — 100% Pass Rate (3/3 Projects)',
    timestamp: '2026-12-08 14:25:29',
  },
  {
    id: 'ev-10',
    src: '/evidence/Screenshot 2026-12-08 142526.png',
    title: 'Run History & Deterministic Build Verification',
    timestamp: '2026-12-08 14:25:26',
  },
  {
    id: 'ev-09',
    src: '/evidence/Screenshot 2026-12-08 142337.png',
    title: 'Phase 1 & 2 Titans — Cargo Clippy & Gate Check',
    timestamp: '2026-12-08 14:23:37',
  },
  {
    id: 'ev-08',
    src: '/evidence/Screenshot 2026-12-08 141600.png',
    title: 'VibeGraph Execution Log #08',
    timestamp: '2026-12-08 14:16:00',
  },
  {
    id: 'ev-07',
    src: '/evidence/Screenshot 2026-12-08 140333.png',
    title: 'VibeGraph Execution Log #07',
    timestamp: '2026-12-08 14:03:33',
  },
  {
    id: 'ev-06',
    src: '/evidence/Screenshot 2026-12-08 140120.png',
    title: 'VibeGraph Execution Log #06',
    timestamp: '2026-12-08 14:01:20',
  },
  {
    id: 'ev-05',
    src: '/evidence/Screenshot 2026-12-08 140050.png',
    title: 'VibeGraph Execution Log #05',
    timestamp: '2026-12-08 14:00:50',
  },
  {
    id: 'ev-04',
    src: '/evidence/Screenshot 2026-12-08 135939.png',
    title: 'VibeGraph Execution Log #04',
    timestamp: '2026-12-08 13:59:39',
  },
  {
    id: 'ev-03',
    src: '/evidence/Screenshot 2026-12-08 135419.png',
    title: 'VibeGraph Execution Log #03',
    timestamp: '2026-12-08 13:54:19',
  },
  {
    id: 'ev-02',
    src: '/evidence/Screenshot 2026-12-08 135332.png',
    title: 'VibeGraph Execution Log #02',
    timestamp: '2026-12-08 13:53:32',
  },
  {
    id: 'ev-01',
    src: '/evidence/Screenshot 2026-12-08 134925.png',
    title: 'VibeGraph Execution Log #01',
    timestamp: '2026-12-08 13:49:25',
  },
];

const STORAGE_KEY = 'vibegraph_custom_evidence_v1';

export function EvidencePage() {
  const [customItems, setCustomItems] = useState<EvidenceItem[]>([]);
  const [lightbox, setLightbox] = useState<EvidenceItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setCustomItems(JSON.parse(saved));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveCustom = (items: EvidenceItem[]) => {
    setCustomItems(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore quota errors
    }
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const newItem: EvidenceItem = {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          src: result,
          title: file.name.replace(/\.[^/.]+$/, ''),
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          isCustom: true,
        };
        saveCustom([newItem, ...customItems]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDeleteCustom = (id: string) => {
    saveCustom(customItems.filter((item) => item.id !== id));
    if (lightbox?.id === id) setLightbox(null);
  };

  const handleDownload = (item: EvidenceItem) => {
    const link = document.createElement('a');
    link.href = item.src;
    link.download = `${item.title.replace(/[^a-z0-9_-]+/gi, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const allItems = [...customItems, ...DEFAULT_EVIDENCE];

  return (
    <div className="min-h-screen bg-[#F5F2EE] pt-14 pb-24 text-[#050507]">
      <div className="mx-auto max-w-6xl px-6">
        {/* VibeGraph Identity Header */}
        <div className="rounded-2xl border border-[#D6CFC5] bg-[#FAF8F5] p-8 text-center sm:p-12">
          <p className="font-mono text-[11px] font-semibold tracking-[0.25em] text-[#A64400] uppercase">
            REHAN QUANT LAB
          </p>
          <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-[#050507] sm:text-5xl">
            VibeGraph Evidence Vault
          </h1>
          <p className="mt-3 font-mono text-xs font-medium tracking-wide text-[#A64400] uppercase">
            Executable Engineering Infrastructure for AI Coding Agents
          </p>

          <div className="mx-auto my-6 h-px max-w-md bg-[#E5E0D8]" />

          <p className="font-mono text-sm font-semibold tracking-wide text-[#050507] sm:text-base">
            Execute. Verify. Record. Recalibrate.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#524B44]">
            Historical Generation I execution screenshots and sample run histories. Maintained strictly within
            accepted evidence boundaries—no fabricated superiority claims or unverified metrics.
          </p>
          <p className="mt-5 font-serif text-sm italic text-[#050507]">
            In God We Trust. All Others Must Bring Data.
          </p>
        </div>

        {/* Upload / Controls Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-b border-[#E5E0D8] pb-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[#CC5500]" aria-hidden="true" />
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-[0.18em] text-[#050507] uppercase">
                Persistent Evidence Vault ({allItems.length} Artifacts)
              </h2>
              <p className="mt-1 text-xs text-[#524B44]">
                Unedited execution screenshots, gate-check logs, and reproducible build proofs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/evidence/sample-run-history.json"
              download="vibegraph-run-history.json"
              className="inline-flex items-center gap-2 rounded-lg border border-[#D6CFC5] bg-[#FAF8F5] px-4 py-2 font-mono text-[11px] font-medium tracking-wider text-[#050507] uppercase transition-colors hover:border-[#CC5500] hover:text-[#A64400]"
            >
              <FileJson className="h-3.5 w-3.5 text-[#CC5500]" aria-hidden="true" />
              Download run-history.json
            </a>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#050507] px-4 py-2 font-mono text-[11px] font-semibold tracking-wider text-[#F5F2EE] uppercase transition-colors hover:bg-[#CC5500]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload Local Proof
            </button>
          </div>
        </div>

        {/* Evidence Grid */}
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {allItems.map((item) => (
            <div
              key={item.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#D6CFC5] bg-[#FAF8F5] transition-colors hover:border-[#CC5500]"
            >
              <div
                onClick={() => setLightbox(item)}
                className="relative aspect-video w-full cursor-pointer overflow-hidden bg-[#050507]"
              >
                <img
                  src={item.src}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-[#050507]/55 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1.5 rounded bg-[#FAF8F5] px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#050507] uppercase">
                    <ZoomIn className="h-3.5 w-3.5 text-[#CC5500]" aria-hidden="true" />
                    Inspect
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#050507]">{item.title}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#524B44]">{item.timestamp}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E5E0D8] pt-3">
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#A64400] uppercase hover:text-[#050507]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </button>
                  {item.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustom(item.id)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-[#991B1B] uppercase hover:underline"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050507]/85 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-6xl overflow-hidden rounded-xl border border-[#D6CFC5] bg-[#FAF8F5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E0D8] px-4 py-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#050507]">{lightbox.title}</p>
                <p className="font-mono text-[10px] text-[#524B44]">{lightbox.timestamp}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleDownload(lightbox)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#D6CFC5] px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#A64400] uppercase hover:border-[#CC5500]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Close lightbox"
                  className="p-1 text-[#524B44] hover:text-[#050507]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <img
              src={lightbox.src}
              alt={lightbox.title}
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
