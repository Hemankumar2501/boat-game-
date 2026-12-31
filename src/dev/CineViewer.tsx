import { FastForward, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { CutsceneSnapshot } from '../cinematics/engine/types';

interface CineViewerProps {
  snapshot: CutsceneSnapshot;
  onTogglePause: () => void;
  onPrevShot: () => void;
  onNextShot: () => void;
  onSeek: (globalTime: number) => void;
  onSkipExit: () => void;
}

/**
 * Dev cutscene inspection bar activated via `?cine=<id>`.
 * Supports play/pause, timeline scrubbing, shot-stepping, and skip/onEnd verification.
 */
export function CineViewer({
  snapshot,
  onTogglePause,
  onPrevShot,
  onNextShot,
  onSeek,
  onSkipExit,
}: CineViewerProps) {
  return (
    <aside
      data-testid="cine-viewer"
      aria-label="Cutscene viewer"
      className="fixed left-1/2 -translate-x-1/2 bottom-3 z-50 w-[calc(100vw-20px)] max-w-[740px] rounded-md bg-[rgba(5,14,24,0.94)] border border-[#f4d498]/45 text-white px-3.5 py-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)] flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#f4d498] font-bold uppercase tracking-wider shrink-0">
            ?cine={snapshot.cutsceneId}
          </span>
          <span className="text-white/80 truncate">
            Shot {snapshot.shotIndex + 1}/{snapshot.shotCount}: <strong>{snapshot.shotLabel}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 text-white/75 tabular-nums shrink-0">
          <span>
            {snapshot.globalTime.toFixed(1)}s / {snapshot.totalDuration.toFixed(1)}s
          </span>
          <button
            type="button"
            data-testid="cine-viewer-skip"
            onClick={onSkipExit}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] uppercase tracking-wider cursor-pointer"
          >
            <FastForward className="w-3 h-3" aria-hidden="true" />
            Skip / onEnd
          </button>
          <button
            type="button"
            aria-label="Close cutscene viewer"
            onClick={onSkipExit}
            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="cine-viewer-prev"
          aria-label="Previous shot"
          onClick={onPrevShot}
          className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
        >
          <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-testid="cine-viewer-playpause"
          aria-label={snapshot.paused ? 'Play cutscene' : 'Pause cutscene'}
          onClick={onTogglePause}
          className="px-2.5 py-1.5 rounded bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] font-semibold text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          {snapshot.paused ? <Play className="w-3.5 h-3.5" aria-hidden="true" /> : <Pause className="w-3.5 h-3.5" aria-hidden="true" />}
          {snapshot.paused ? 'Play' : 'Pause'}
        </button>
        <button
          type="button"
          data-testid="cine-viewer-next"
          aria-label="Next shot"
          onClick={onNextShot}
          className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
        >
          <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <input
          type="range"
          data-testid="cine-viewer-scrub"
          aria-label="Scrub cutscene timeline"
          min={0}
          max={Math.max(0.1, snapshot.totalDuration)}
          step={0.05}
          value={Math.min(snapshot.totalDuration, snapshot.globalTime)}
          onChange={(e) => onSeek(parseFloat(e.target.value))}
          className="flex-1 min-w-0 accent-[#f4d498] cursor-pointer"
        />

        <span className="hidden sm:inline text-[10px] font-mono text-white/55 shrink-0">
          {snapshot.overlay}
        </span>
      </div>
    </aside>
  );
}
