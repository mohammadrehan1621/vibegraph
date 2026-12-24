import { useEffect } from 'react';

interface PreloaderProps {
  visible: boolean;
  onDismiss: () => void;
}

/**
 * Restored VibeGraph Generation I cinematic introductory entrance.
 * - Preserves original ~2.8s timing, centered wordmark, divider rule, tagline, and smooth slide-up exit.
 * - Uses institutional Soft Ivory (#F5F2EE), Galaxy Black (#050507), and Burnt Orange (#CC5500).
 * - Provides an explicit keyboard-accessible Skip button and Escape dismissal.
 * - Respects prefers-reduced-motion: reduce (dismisses immediately).
 */
export function Preloader({ visible, onDismiss }: PreloaderProps) {
  useEffect(() => {
    if (!visible) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onDismiss();
      return;
    }
    const timer = window.setTimeout(onDismiss, 2800);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, onDismiss]);

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="VibeGraph introductory entrance"
      data-testid="vg-preloader"
      onClick={onDismiss}
      className={`fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center bg-[#F5F2EE] px-6 text-[#050507] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'translate-y-0' : 'pointer-events-none -translate-y-full'
      }`}
    >
      <p className="font-mono text-[11px] font-semibold tracking-[0.35em] text-[#A64400] uppercase">
        Rehan Quant Lab
      </p>
      <h2 className="mt-4 font-serif text-5xl font-semibold tracking-tight sm:text-7xl">
        Vibe<span className="text-[#CC5500]">Graph</span>
      </h2>
      <div className="mt-6 h-[1px] w-44 bg-gradient-to-r from-transparent via-[#CC5500] to-transparent" />
      <p className="mt-4 font-mono text-[11px] font-medium tracking-[0.22em] text-[#524B44] uppercase">
        The Blueprint Before the Prompt.
      </p>
      <p className="mt-2 max-w-md text-center text-xs text-[#524B44]">
        Structured intent. Governed execution. Evidence-backed completion.
      </p>

      <button
        type="button"
        data-testid="vg-preloader-skip"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        className="mt-10 rounded-full border border-[#050507]/25 bg-[#FAF8F5] px-5 py-2 font-mono text-[11px] font-semibold tracking-[0.2em] text-[#050507] uppercase transition-colors hover:border-[#CC5500] hover:text-[#A64400] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CC5500]"
      >
        Skip
      </button>
    </div>
  );
}
