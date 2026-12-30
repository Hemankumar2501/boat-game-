import type { AssetProgress } from '../game/assetPreloader';

interface LoadingScreenProps {
  progress: AssetProgress;
  fadingOut: boolean;
}

export function LoadingScreen({ progress, fadingOut }: LoadingScreenProps) {
  const shipPct = Math.min(100, Math.round((progress.shipLoaded / Math.max(1, progress.shipTotal)) * 100));
  const monsterPct = Math.min(100, Math.round((progress.monsterLoaded / Math.max(1, progress.monsterTotal)) * 100));
  const totalPct = Math.min(100, Math.max(0, progress.overallPct));

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#071829] via-[#0c2640] to-[#081928] text-white px-6 transition-opacity duration-500 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label={`Loading Pelagic ${totalPct}%`}
    >
      {/* Subtle ambient glow behind crest */}
      <div
        className="absolute w-72 h-72 rounded-full bg-[#38bdf8]/10 blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative flex flex-col items-center w-full max-w-md">
        {/* Spinning maritime compass rose crest */}
        <div className="relative w-16 h-16 mb-5 flex items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            className="w-16 h-16 animate-spin"
            style={{ animationDuration: '9s' }}
            aria-hidden="true"
          >
            <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(244,212,152,0.22)" strokeWidth="1.5" strokeDasharray="4 4" />
            <circle cx="32" cy="32" r="21" fill="none" stroke="rgba(125,211,252,0.28)" strokeWidth="1" />
            <path d="M32 4 L35.5 28.5 L32 32 L28.5 28.5 Z" fill="#f4d498" />
            <path d="M32 60 L35.5 35.5 L32 32 L28.5 35.5 Z" fill="rgba(244,212,152,0.45)" />
            <path d="M4 32 L28.5 28.5 L32 32 L28.5 35.5 Z" fill="rgba(125,211,252,0.45)" />
            <path d="M60 32 L35.5 28.5 L32 32 L35.5 35.5 Z" fill="rgba(125,211,252,0.65)" />
          </svg>
          <span className="absolute w-2.5 h-2.5 rounded-full bg-[#f4d498] shadow-[0_0_12px_rgba(244,212,152,0.85)]" />
        </div>

        <h1 className="font-display text-5xl sm:text-6xl font-semibold tracking-[0.16em] text-[#fbf7ef] title-text-shadow">
          PELAGIC
        </h1>
        <p className="mt-1 text-xs sm:text-sm tracking-[0.22em] uppercase text-sky-200/75">
          Preparing Open Sea Voyage
        </p>

        {/* Primary overall progress bar */}
        <div className="w-full mt-8">
          <div className="flex items-center justify-between text-[11px] font-medium tracking-wider mb-2">
            <span className="text-white/85">{progress.stageLabel}</span>
            <span className="font-mono tabular-nums text-[#f4d498] font-semibold">{totalPct}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/10 border border-white/10 overflow-hidden shadow-inner">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] via-[#7dd3fc] to-[#f4d498] transition-all duration-200"
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </div>

        {/* Individual 3D asset progress meters */}
        <div className="w-full grid grid-cols-2 gap-3 mt-5">
          <div className="rounded-md bg-[rgba(4,16,30,0.48)] border border-white/10 px-3 py-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
              <span>VOC Ship</span>
              <span className="font-mono tabular-nums text-white/90">{shipPct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#f4d498] transition-all duration-150"
                style={{ width: `${shipPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-md bg-[rgba(4,16,30,0.48)] border border-white/10 px-3 py-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-white/70 mb-1.5">
              <span>Ice Creature</span>
              <span className="font-mono tabular-nums text-white/90">{monsterPct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-400 transition-all duration-150"
                style={{ width: `${monsterPct}%` }}
              />
            </div>
          </div>
        </div>

        <p className="mt-6 text-[11px] text-white/50 text-center tracking-wide">
          Textures optimized to 1024px · Preloading models &amp; shaders for smooth sailing
        </p>
      </div>
    </div>
  );
}
