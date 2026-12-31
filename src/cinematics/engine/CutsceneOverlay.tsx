import { useMemo } from 'react';
import type { CutsceneSnapshot } from '../engine/types';
import { CrewPortrait, getSpeakerDisplayName } from '../portraits/CrewPortrait';

interface CutsceneOverlayProps {
  snapshot: CutsceneSnapshot;
  reducedMotion: boolean;
  viewerActive?: boolean;
  onAdvance: () => void;
  onSkipHoldChange: (holding: boolean) => void;
}

/**
 * Full-screen in-engine cinematic overlay:
 * - Letterbox bars sliding over 0.4 s
 * - Shot 1 ink ripple abyss
 * - Shots 2-3 ink-wash memory scenes on parchment with ONE accent colour (#2c7da0)
 * - Shot 4 silent wake-drawn PELAGIC / Seven Drowned Bells titlecard
 * - Shot 5 speed lines (removed under reducedMotion)
 * - Shot 6 gull swooping away with an upside-down map
 * - Layered 2D portrait dialogue box + 1 s Hold-Esc skip progress ring
 */
export function CutsceneOverlay({
  snapshot,
  reducedMotion,
  viewerActive = false,
  onAdvance,
  onSkipHoldChange,
}: CutsceneOverlayProps) {
  const barOffsetPct = (1 - snapshot.barProgress) * 100;
  const mouthOpen =
    snapshot.line !== null &&
    !snapshot.lineComplete &&
    Math.floor(snapshot.shotTime * 8) % 2 === 0;
  const shownText = snapshot.line ? snapshot.line.text.slice(0, snapshot.visibleChars) : '';
  const skipRingCirc = 2 * Math.PI * 14;
  const skipRingDash = skipRingCirc * (1 - snapshot.skipHoldProgress);

  // Subtle deterministic falling bell offsets for Shot 3
  const bellDrops = useMemo(
    () => [
      { x: 112, delay: 0.9 },
      { x: 204, delay: 1.8 },
      { x: 298, delay: 2.9 },
      { x: 400, delay: 3.9 },
      { x: 502, delay: 4.9 },
      { x: 596, delay: 5.9 },
      { x: 688, delay: 6.9 },
    ],
    [],
  );

  if (!snapshot.active && snapshot.barProgress <= 0.01) {
    return null;
  }

  const isInkBlack = snapshot.overlay === 'ink' && snapshot.memoryStage === 'black_bell';
  const isMemory = snapshot.overlay === 'memory';
  const isTitleCard = snapshot.overlay === 'titlecard';
  const isSpeedLines = snapshot.overlay === 'speedlines' && !reducedMotion;

  return (
    <div
      data-testid="cutscene-overlay"
      className="fixed inset-0 z-30 overflow-hidden select-none"
      style={{ pointerEvents: snapshot.active ? 'auto' : 'none' }}
      onClick={(e) => {
        // Avoid accidental clicks originating inside the dev viewer bar
        if ((e.target as HTMLElement).closest?.('[data-testid="cine-viewer"]')) return;
        if (snapshot.active) onAdvance();
      }}
    >
      {/* Shot 1: Pure dark ink water + expanding light ripples from one deep bell note */}
      {snapshot.active && isInkBlack && (
        <div
          data-testid="cine-stage-black-bell"
          className="absolute inset-0 bg-[#040910] flex items-center justify-center"
        >
          <svg viewBox="0 0 800 450" className="w-full h-full max-w-[1600px]" preserveAspectRatio="xMidYMid slice">
            {[0, 1, 2, 3].map((idx) => {
              const t = Math.max(0, (snapshot.shotTime - 0.55 - idx * 1.15) / 4.2);
              if (t <= 0 || t >= 1) return null;
              const rx = 20 + t * 340;
              const ry = 8 + t * 110;
              return (
                <ellipse
                  key={idx}
                  cx="400"
                  cy="240"
                  rx={rx}
                  ry={ry}
                  fill="none"
                  stroke="#f4d498"
                  strokeWidth={Math.max(0.8, (1 - t) * 4.2)}
                  opacity={(1 - t) * 0.78}
                />
              );
            })}
            {/* Faint submerged bell silhouette */}
            <g opacity={Math.min(0.6, Math.max(0, (snapshot.shotTime - 0.5) * 0.25))}>
              <path
                d="M400 185 C382 185 372 206 370 232 L362 252 L438 252 L430 232 C428 206 418 185 400 185 Z"
                fill="none"
                stroke="#f4d498"
                strokeWidth="1.6"
              />
              <circle cx="400" cy="260" r="5" fill="#f4d498" opacity="0.6" />
            </g>
          </svg>
        </div>
      )}

      {/* Shots 2 & 3: Ink-wash memory scenes on parchment with ONE accent colour (#2c7da0) */}
      {snapshot.active && isMemory && (
        <div
          data-testid={`cine-stage-${snapshot.memoryStage ?? 'memory'}`}
          className="absolute inset-0 bg-[#efe6d5] flex items-center justify-center"
        >
          {/* Subtle paper grain overlay */}
          <div
            className="absolute inset-0 opacity-25 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(rgba(38,32,26,0.22) 1px, transparent 1px), radial-gradient(rgba(44,125,160,0.08) 2px, transparent 2px)',
              backgroundSize: '26px 26px, 52px 52px',
            }}
          />
          <svg viewBox="0 0 800 450" className="w-full h-full max-w-[1600px]" preserveAspectRatio="xMidYMid slice">
            {/* Horizon ink wash band in single accent colour (#2c7da0) */}
            <rect x="0" y="290" width="800" height="160" fill="#2c7da0" opacity="0.22" />
            <path
              d={`M 0 296 Q 200 ${282 + Math.sin(snapshot.shotTime * 1.1) * 14} 400 298 T 800 292 L 800 450 L 0 450 Z`}
              fill="#2c7da0"
              opacity={snapshot.memoryStage === 'chains_snap' ? 0.42 : 0.34}
            />
            <path
              d={`M 0 326 Q 220 ${338 + Math.cos(snapshot.shotTime * 1.4) * 12} 440 324 T 800 330 L 800 450 L 0 450 Z`}
              fill="#2c7da0"
              opacity="0.48"
            />

            {/* Seven towers & bells */}
            {bellDrops.map((b, i) => {
              const towerH = i === 3 ? 168 : 112 + (i % 3) * 20;
              const topY = 294 - towerH;
              const isSnapping = snapshot.memoryStage === 'chains_snap';
              const dropT = isSnapping ? Math.max(0, (snapshot.shotTime - b.delay) / 2.2) : 0;
              const clampedDrop = Math.min(1.4, dropT);
              const bellY = topY + 26 + clampedDrop * clampedDrop * 180;
              const chainBroken = isSnapping && snapshot.shotTime >= b.delay;
              const splashT = isSnapping ? Math.max(0, (snapshot.shotTime - (b.delay + 1.05)) / 1.4) : 0;

              return (
                <g key={i}>
                  {/* Ink tower pillar */}
                  <rect
                    x={b.x - 14}
                    y={topY}
                    width="28"
                    height={towerH + 14}
                    fill="#26201a"
                    opacity="0.88"
                    rx="2"
                  />
                  {/* Crossbeam */}
                  <line x1={b.x - 26} y1={topY + 4} x2={b.x + 26} y2={topY + 4} stroke="#26201a" strokeWidth="5" strokeLinecap="round" />
                  {/* Chain */}
                  {!chainBroken && (
                    <line x1={b.x} y1={topY + 6} x2={b.x} y2={bellY - 12} stroke="#26201a" strokeWidth="2.5" strokeDasharray="4 3" />
                  )}
                  {/* Falling / hanging bell */}
                  {clampedDrop < 1.35 && (
                    <g transform={`translate(${b.x}, ${bellY}) rotate(${chainBroken ? (i % 2 === 0 ? 18 : -18) * clampedDrop : Math.sin(snapshot.shotTime * 1.4 + i) * 4})`}>
                      <path
                        d="M0 -14 C-10 -14 -14 -2 -16 10 L-20 18 L20 18 L16 10 C14 -2 10 -14 0 -14 Z"
                        fill="#2c7da0"
                        stroke="#26201a"
                        strokeWidth="2.2"
                      />
                      <circle cx="0" cy="21" r="3" fill="#26201a" />
                    </g>
                  )}
                  {/* Splash ring on water */}
                  {splashT > 0 && splashT < 1 && (
                    <ellipse
                      cx={b.x}
                      cy="304"
                      rx={14 + splashT * 52}
                      ry={4 + splashT * 14}
                      fill="none"
                      stroke="#2c7da0"
                      strokeWidth={Math.max(1, (1 - splashT) * 3.5)}
                      opacity={1 - splashT}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Shot 4 / Boss Reveal: Titlecard ("PELAGIC" or "THE HOARFATHER") */}
      {snapshot.active && isTitleCard && (
        <div
          data-testid="cine-stage-titlecard"
          className={`absolute inset-0 flex flex-col items-center justify-center px-6 text-center ${
            snapshot.cutsceneId === 'hoarfather_reveal'
              ? 'bg-[rgba(4,12,24,0.58)]'
              : 'bg-[#040c16]'
          }`}
        >
          <div className="relative flex flex-col items-center">
            <h1
              className="font-display text-5xl sm:text-8xl tracking-[0.2em] text-[#fbf7ef] font-semibold"
              style={{
                opacity: Math.min(1, snapshot.shotTime / 0.8),
                transition: 'opacity 0.2s linear',
              }}
            >
              {snapshot.cutsceneId === 'hoarfather_reveal'
                ? 'THE HOARFATHER'
                : snapshot.cutsceneId === 'first_shore'
                  ? 'THE FIRST SHORE'
                  : 'PELAGIC'}
            </h1>
            <svg viewBox="0 0 420 28" className="w-[260px] sm:w-[400px] h-7 mt-1 overflow-visible">
              <path
                d="M 10 14 Q 110 2 210 14 T 410 14"
                fill="none"
                stroke="#2c7da0"
                strokeWidth="3"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={Math.max(0, 100 - ((snapshot.shotTime - 0.3) / 1.8) * 100)}
              />
              <path
                d="M 40 20 Q 140 12 240 20 T 380 20"
                fill="none"
                stroke="#f4d498"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.7"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={Math.max(0, 100 - ((snapshot.shotTime - 0.6) / 1.8) * 100)}
              />
            </svg>
            <p
              className="mt-2 text-xs sm:text-base tracking-[0.3em] uppercase text-[#f4d498]/90 font-medium"
              style={{
                opacity: Math.min(1, Math.max(0, (snapshot.shotTime - 0.7) / 0.9)),
              }}
            >
              {snapshot.cutsceneId === 'hoarfather_reveal'
                ? 'Keeper Who Would Not Leave'
                : snapshot.cutsceneId === 'first_shore'
                  ? 'The Endless Sea Folds Back'
                  : 'Seven Drowned Bells'}
            </p>
          </div>
        </div>
      )}

      {/* Shot 5: Speed lines burst (disabled when reducedMotion is active) */}
      {snapshot.active && isSpeedLines && (
        <svg viewBox="0 0 800 450" className="absolute inset-0 w-full h-full pointer-events-none opacity-42" preserveAspectRatio="xMidYMid slice">
          {Array.from({ length: 28 }).map((_, idx) => {
            const ang = (idx / 28) * Math.PI * 2;
            const r1 = 210 + (idx % 3) * 26;
            return (
              <line
                key={idx}
                x1={400 + Math.cos(ang) * r1}
                y1={225 + Math.sin(ang) * (r1 * 0.6)}
                x2={400 + Math.cos(ang) * 520}
                y2={225 + Math.sin(ang) * 380}
                stroke={idx % 2 === 0 ? '#ffffff' : '#f4d498'}
                strokeWidth={idx % 4 === 0 ? 3.2 : 1.4}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}

      {/* Flash transition (disabled under reducedMotion) */}
      {!reducedMotion && snapshot.flashAlpha > 0.01 && (
        <div
          className="absolute inset-0 bg-[#fff8ea] pointer-events-none"
          style={{ opacity: snapshot.flashAlpha }}
        />
      )}

      {/* Shot 6: Gull swoops across stealing the captain's upside-down map */}
      {snapshot.active && snapshot.gullActive && (
        <div
          data-testid="cine-gull-steal"
          className="absolute top-[22%] left-0 pointer-events-none transition-transform duration-100"
          style={{
            transform: `translate3d(${Math.min(125, Math.max(-20, ((snapshot.shotTime - 4.1) / 3.6) * 145 - 15))}vw, ${-Math.sin(Math.max(0, snapshot.shotTime - 4.1) * 1.4) * 38}px, 0)`,
          }}
        >
          <svg viewBox="0 0 140 80" className="w-28 sm:w-36 h-auto drop-shadow-[0_6px_12px_rgba(0,0,0,0.4)]">
            {/* Upside-down map dangling from gull beak */}
            <g transform="translate(86, 44) rotate(168)">
              <rect x="-18" y="-14" width="36" height="24" rx="2" fill="#efe6d5" stroke="#5c4028" strokeWidth="2" />
              <path d="M-12 -6 Q0 2 10 -8 M-8 4 L8 6" fill="none" stroke="#2c7da0" strokeWidth="1.6" strokeDasharray="3 2" />
              <text x="0" y="0" textAnchor="middle" fill="#8b2635" fontSize="9" fontWeight="700">N</text>
            </g>
            {/* Cheeky white coastal gull silhouette */}
            <path d="M10 38 Q42 6 70 28 Q94 6 126 30 Q94 34 72 36 Q48 44 10 38 Z" fill="#fbf7ef" stroke="#18212b" strokeWidth="2" />
            <circle cx="88" cy="27" r="2.2" fill="#18212b" />
            <path d="M98 28 L112 31 L98 35 Z" fill="#f59e0b" stroke="#78350f" strokeWidth="1.2" />
          </svg>
        </div>
      )}

      {/* Letterbox bars (slide in/out smoothly over 0.4 s) */}
      <div
        data-testid="letterbox-top"
        className="absolute top-0 inset-x-0 h-[10vh] max-h-[82px] bg-[#04080e] pointer-events-none"
        style={{ transform: `translateY(-${barOffsetPct}%)` }}
      />
      <div
        data-testid="letterbox-bottom"
        className="absolute bottom-0 inset-x-0 h-[13vh] min-h-[88px] max-h-[124px] bg-[#04080e] pointer-events-none"
        style={{ transform: `translateY(${barOffsetPct}%)` }}
      />

      {/* Dialogue box inside safe area above bottom letterbox / viewer bar */}
      {snapshot.active && snapshot.line && (
        <div
          data-testid="cine-dialogue"
          className={`fixed left-1/2 -translate-x-1/2 w-[calc(100vw-24px)] max-w-[660px] z-40 flex items-end gap-3 bg-[rgba(7,22,38,0.92)] border border-[#f4d498]/45 rounded-lg p-3 sm:p-4 shadow-[0_14px_40px_rgba(0,0,0,0.65)] ${
            viewerActive ? 'bottom-[132px] sm:bottom-28' : 'bottom-6 sm:bottom-8'
          }`}
        >
          <CrewPortrait
            who={snapshot.line.who}
            mood={snapshot.line.mood}
            mouthOpen={mouthOpen}
            className="w-16 h-16 sm:w-20 sm:h-20"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[#f4d498]">
                {getSpeakerDisplayName(snapshot.line.who)}
              </span>
              {snapshot.lineComplete && (
                <span className="text-[10px] font-mono uppercase tracking-wider text-white/55">
                  Click / Enter
                </span>
              )}
            </div>
            <p className="font-display text-xl sm:text-2xl text-[#fbf7ef] leading-snug min-h-[1.8rem]">
              {shownText}
            </p>
          </div>
        </div>
      )}

      {/* Hold Esc (1 s) to Skip indicator — also press-and-hold clickable for touch! */}
      {snapshot.active && !viewerActive && (
        <button
          type="button"
          data-testid="cine-skip-btn"
          aria-label="Hold to skip cutscene"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            e.stopPropagation();
            onSkipHoldChange(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onSkipHoldChange(false);
          }}
          onPointerCancel={() => onSkipHoldChange(false)}
          onPointerLeave={() => onSkipHoldChange(false)}
          className="fixed top-[max(14px,env(safe-area-inset-top))] right-4 z-40 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[rgba(7,22,38,0.82)] border border-white/25 text-white/90 text-[11px] font-mono uppercase tracking-wider hover:bg-[rgba(12,34,58,0.94)] cursor-pointer"
        >
          <svg viewBox="0 0 36 36" className="w-6 h-6 -ml-1">
            <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="#f4d498"
              strokeWidth="2.5"
              strokeDasharray={skipRingCirc}
              strokeDashoffset={skipRingDash}
              transform="rotate(-90 18 18)"
            />
          </svg>
          <span>{snapshot.skipHoldProgress > 0.02 ? 'Skipping...' : 'Hold Esc · Skip'}</span>
        </button>
      )}
    </div>
  );
}
