import { useEffect } from 'react';

interface PreloaderProps {
  visible: boolean;
  onDismiss: () => void;
}

export function Preloader({ visible, onDismiss }: PreloaderProps) {
  useEffect(() => {
    if (!visible) return;
    const minTimer = setTimeout(onDismiss, 1800);
    return () => clearTimeout(minTimer);
  }, [visible, onDismiss]);

  return (
    <div
      onClick={onDismiss}
      className={`fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center bg-[#0a0a0f] px-6 text-white transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'translate-y-0' : '-translate-y-full pointer-events-none'
      }`}
    >
      <p className="font-mono text-[11px] tracking-[0.35em] text-amber-400 uppercase">
        Rehan Quant Lab
      </p>
      <h1 className="mt-4 font-serif text-5xl font-semibold tracking-tight sm:text-7xl">
        Vibe<span className="text-violet-400">Graph</span>
      </h1>
      <div className="mt-6 h-[1px] w-44 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
      <p className="mt-4 font-mono text-[10px] tracking-[0.25em] text-zinc-400 uppercase">
        The Blueprint Before the Prompt
      </p>
    </div>
  );
}
