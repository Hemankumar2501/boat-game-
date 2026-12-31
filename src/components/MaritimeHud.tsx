import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  Skull,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { ATMOSPHERE_PRESETS } from '../game/atmosphere';
import type { GameState } from '../game/core/stateMachine';
import {
  SEA_PRESETS,
  type CameraMode,
  type HudSnapshot,
  type SeaState,
  type TimeOfDay,
  type WeatherMode,
} from '../game/types';
import { WEATHER_PRESETS } from '../game/weather';

interface MaritimeHudProps {
  gameState: GameState;
  hud: HudSnapshot;
  seaState: SeaState;
  timeOfDay: TimeOfDay;
  weatherMode: WeatherMode;
  cameraMode: CameraMode;
  muted: boolean;
  settingsOpen: boolean;
  aimLocked: boolean;
  onStart: () => void;
  onResume: () => void;
  onPause: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onHorn: () => void;
  onToggleMonster: () => void;
  onFireShot: () => void;
  onRepairBoat: () => void;
  onSeaStateChange: (s: SeaState) => void;
  onTimeOfDayChange: (t: TimeOfDay) => void;
  onWeatherModeChange: (w: WeatherMode) => void;
  onCameraModeChange: (c: CameraMode) => void;
  onToggleMute: () => void;
  onToggleSettings: () => void;
  onTouchControl: (throttle: number, steer: number, boost: boolean) => void;
}

const SEA_OPTIONS: SeaState[] = ['calm', 'swell', 'choppy'];
const TIME_OPTIONS: TimeOfDay[] = ['morning', 'noon', 'sunset', 'night'];
const WEATHER_OPTIONS: WeatherMode[] = ['auto', 'clear', 'breezy', 'fog', 'storm'];
const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'helm', label: 'Helm' },
  { id: 'wake', label: 'Wake' },
  { id: 'high', label: 'Aerial' },
];

export function MaritimeHud(props: MaritimeHudProps) {
  const {
    gameState,
    hud,
    seaState,
    timeOfDay,
    weatherMode,
    cameraMode,
    muted,
    settingsOpen,
    aimLocked,
  } = props;

  const isPlayable = gameState === 'sailing' || gameState === 'combat';
  const combat = hud.combat;
  const monsterActive =
    combat !== undefined &&
    (combat.monsterPhase === 'spawning' || combat.monsterPhase === 'active');
  const monsterVisible = combat !== undefined && combat.monsterPhase !== 'inactive';
  const showCombatStats =
    combat !== undefined &&
    (monsterVisible || combat.boatHp < combat.boatMaxHp || combat.reloadRemainingSec > 0 || combat.killsCount > 0);

  // Subtle fade after 4 s of calm sailing (never during combat, pause, or settings)
  const [calmFaded, setCalmFaded] = useState(false);
  const calmTimerRef = useRef<number | null>(null);

  const wakeHud = useCallback(() => {
    setCalmFaded(false);
    if (calmTimerRef.current !== null) window.clearTimeout(calmTimerRef.current);
    if (gameState === 'sailing' && !settingsOpen && !showCombatStats) {
      calmTimerRef.current = window.setTimeout(() => setCalmFaded(true), 4000);
    }
  }, [gameState, settingsOpen, showCombatStats]);

  useEffect(() => {
    wakeHud();
    window.addEventListener('pointermove', wakeHud, { passive: true });
    window.addEventListener('keydown', wakeHud);
    return () => {
      if (calmTimerRef.current !== null) window.clearTimeout(calmTimerRef.current);
      window.removeEventListener('pointermove', wakeHud);
      window.removeEventListener('keydown', wakeHud);
    };
  }, [wakeHud]);

  // Detect coarse-pointer devices (phones/tablets in portrait OR landscape)
  const [isTouchDevice, setIsTouchDevice] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(pointer: coarse)');
    const onChange = () => setIsTouchDevice(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Zero-re-render floating crosshair tracker when aiming during combat
  const crosshairRef = useRef<HTMLDivElement | null>(null);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const [pointerSeen, setPointerSeen] = useState(false);

  useEffect(() => {
    if (!monsterActive || !isPlayable) {
      setPointerSeen(false);
      return;
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      lastMouseRef.current.x = e.clientX;
      lastMouseRef.current.y = e.clientY;
      if (crosshairRef.current) {
        crosshairRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      }
      setPointerSeen(true);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [monsterActive, isPlayable]);

  useEffect(() => {
    if (pointerSeen && crosshairRef.current) {
      crosshairRef.current.style.transform = `translate3d(${lastMouseRef.current.x}px, ${lastMouseRef.current.y}px, 0)`;
    }
  }, [pointerSeen]);

  // Track active pointer-held touch controls (with Boost)
  const [touchState, setTouchState] = useState({
    fwd: false,
    rev: false,
    left: false,
    right: false,
    boost: false,
  });
  const touchRef = useRef(touchState);

  const emitTouch = useCallback(
    (next: typeof touchState) => {
      touchRef.current = next;
      setTouchState(next);
      const thr = (next.fwd ? 1 : 0) - (next.rev ? 1 : 0);
      const str = (next.right ? 1 : 0) - (next.left ? 1 : 0);
      props.onTouchControl(thr, str, next.boost);
    },
    [props],
  );

  useEffect(() => {
    if (!isPlayable) {
      const zero = { fwd: false, rev: false, left: false, right: false, boost: false };
      touchRef.current = zero;
      setTouchState(zero);
    }
  }, [isPlayable]);

  const bindHold = (key: keyof typeof touchState) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      emitTouch({ ...touchRef.current, [key]: true });
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      emitTouch({ ...touchRef.current, [key]: false });
    },
    onPointerCancel: () => {
      emitTouch({ ...touchRef.current, [key]: false });
    },
    onLostPointerCapture: () => {
      emitTouch({ ...touchRef.current, [key]: false });
    },
  });

  if (gameState === 'title') {
    return (
      <div className="fixed inset-0 pointer-events-none flex flex-col justify-between items-center px-6 py-10 sm:py-14 z-10">
        <div className="flex flex-col items-center text-center mt-2 sm:mt-4">
          <svg
            viewBox="0 0 360 88"
            className="w-[260px] sm:w-[360px] h-auto title-text-shadow"
            role="img"
            aria-label="Pelagic"
          >
            <line x1="88" y1="16" x2="152" y2="16" stroke="rgba(255,248,236,0.55)" strokeWidth="1" />
            <line x1="208" y1="16" x2="272" y2="16" stroke="rgba(255,248,236,0.55)" strokeWidth="1" />
            <path
              d="M180 5 L183 14 L192 16 L183 18 L180 27 L177 18 L168 16 L177 14 Z"
              fill="#f4d498"
            />
            <text
              x="180"
              y="70"
              textAnchor="middle"
              fill="#fbf7ef"
              style={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '58px',
                fontWeight: 600,
                letterSpacing: '0.14em',
              }}
            >
              PELAGIC
            </text>
          </svg>

          <p className="mt-1 text-xs sm:text-sm text-white/90 tracking-[0.22em] font-medium uppercase title-text-shadow">
            Seven Drowned Bells
          </p>

          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              props.onStart();
            }}
            className="pointer-events-auto mt-7 px-9 py-3 rounded-md bg-[#f4d498] text-[#0a2239] font-semibold text-sm tracking-[0.14em] uppercase shadow-[0_8px_28px_rgba(4,16,30,0.42)] hover:bg-[#fae2b3] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            Set Sail
          </button>
        </div>

        <p className="text-[11px] sm:text-[13px] text-white/95 tracking-wide hud-text-shadow text-center px-3 py-1 rounded bg-[rgba(4,16,30,0.28)] max-w-[92vw]">
          W/S Sail · A/D Steer · Shift Boost · Space Horn · C View · H Free Sail
        </p>
      </div>
    );
  }

  const speedDisplay = Math.round(hud.speedKnots);
  const headingDisplay = String(Math.round(hud.headingDeg) % 360).padStart(3, '0');
  const distDisplay = hud.distanceNm.toFixed(1);
  const hpPct = combat ? Math.max(0, Math.min(100, (combat.boatHp / combat.boatMaxHp) * 100)) : 100;
  const reloadPct = combat
    ? combat.ammo > 0
      ? 100
      : Math.max(0, Math.min(100, ((combat.reloadDurationSec - combat.reloadRemainingSec) / combat.reloadDurationSec) * 100))
    : 100;
  const ringCircumference = 2 * Math.PI * 20;
  const ringOffset = ringCircumference * (1 - reloadPct / 100);

  const calloutToneClass =
    combat?.calloutTone === 'danger'
      ? 'bg-red-950/88 border-red-400/60 text-red-100'
      : combat?.calloutTone === 'good'
        ? 'bg-emerald-950/88 border-emerald-400/60 text-emerald-100'
        : combat?.calloutTone === 'warn'
          ? 'bg-amber-950/88 border-amber-400/60 text-amber-100'
          : 'bg-[rgba(7,22,38,0.88)] border-white/25 text-white';

  const bossBarContent = monsterVisible && combat && (
    <div
      data-testid="boss-bar"
      className="flex flex-col items-center bg-[rgba(7,22,38,0.84)] border border-sky-400/35 rounded-md px-3 sm:px-4 py-1.5 sm:py-2 shadow-[0_8px_24px_rgba(0,0,0,0.42)] w-full max-w-[260px]"
    >
      <div className="w-full flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.14em] font-semibold">
        <span className="inline-flex items-center gap-1.5 text-sky-200 truncate">
          <Skull className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          Ice Creature
        </span>
        <span className="font-mono text-white/80 tabular-nums shrink-0">
          {combat.monsterPhase === 'dead'
            ? 'SLAIN'
            : combat.monsterPhase === 'despawning'
              ? 'LEAVING'
              : `${combat.monsterDistanceMeters}m`}
        </span>
      </div>

      <div
        className="w-full flex items-center gap-1.5 mt-1.5"
        aria-label={`Monster health ${combat.monsterHp} of ${combat.monsterMaxHp}`}
      >
        {Array.from({ length: combat.monsterMaxHp }).map((_, idx) => (
          <div
            key={idx}
            className={`flex-1 h-2 rounded-sm border transition-all duration-200 ${
              idx < combat.monsterHp
                ? combat.isWindingUp
                  ? 'bg-orange-400 border-orange-200 shadow-[0_0_8px_rgba(251,146,60,0.8)]'
                  : 'bg-rose-500 border-rose-300/60'
                : 'bg-white/10 border-white/10'
            }`}
          />
        ))}
      </div>

      <div className="mt-1 text-[10px] font-medium tracking-wide text-center truncate w-full">
        {combat.monsterPhase === 'active' && combat.isWindingUp && (
          <span className="text-sky-300 font-semibold animate-pulse">
            Charging Meteor · {combat.attackPatternLabel}
          </span>
        )}
        {combat.monsterPhase === 'active' && !combat.isWindingUp && combat.incomingFishCount > 0 && (
          <span className="text-amber-300 font-semibold">
            Meteor Incoming · {combat.nearestFishEtaSec?.toFixed(1)}s
          </span>
        )}
        {combat.monsterPhase === 'active' && !combat.isWindingUp && combat.incomingFishCount === 0 && (
          <span className="text-white/70 font-mono tabular-nums">
            Next meteor in {combat.throwCooldownSec.toFixed(1)}s
          </span>
        )}
        {combat.monsterPhase === 'spawning' && (
          <span className="text-teal-300">Surfacing...</span>
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between overflow-hidden">
      {/* Subtle hit vignette / dodge-heal edge glow */}
      {combat && combat.hitVignetteAlpha > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 110px 28px rgba(239, 68, 68, 0.55)',
            opacity: combat.hitVignetteAlpha,
          }}
          aria-hidden="true"
        />
      )}
      {combat && combat.regenActive && (
        <div
          className="fixed inset-0 pointer-events-none animate-pulse"
          style={{
            boxShadow: 'inset 0 0 70px 10px rgba(16, 185, 129, 0.28)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Floating mouse aim crosshair reticle during active monster fight */}
      {isPlayable && monsterActive && !combat?.boatSunk && pointerSeen && (
        <div
          ref={crosshairRef}
          className="fixed top-0 left-0 pointer-events-none z-20 -ml-7 -mt-7 flex flex-col items-center"
          style={{ willChange: 'transform' }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 56 56" className="w-14 h-14 drop-shadow-[0_0_4px_rgba(0,0,0,0.8)]">
            <circle cx="28" cy="28" r="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />
            <circle
              cx="28"
              cy="28"
              r="20"
              fill="none"
              stroke={combat.ammo > 0 ? (aimLocked ? '#fde047' : '#34d399') : '#f97316'}
              strokeWidth="2.5"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 28 28)"
            />
            <line x1="28" y1="3" x2="28" y2="12" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <line x1="28" y1="44" x2="28" y2="53" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <line x1="3" y1="28" x2="12" y2="28" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <line x1="44" y1="28" x2="53" y2="28" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <circle cx="28" cy="28" r={aimLocked ? 3.5 : 2} fill={aimLocked ? '#fde047' : '#ffffff'} />
          </svg>
          <span
            className={`mt-0.5 text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded bg-[rgba(4,16,30,0.78)] ${
              combat.ammo > 0
                ? aimLocked
                  ? 'text-[#fde047]'
                  : 'text-emerald-300'
                : 'text-amber-300'
            }`}
          >
            {combat.ammo > 0
              ? aimLocked
                ? 'LOCKED · FIRE'
                : 'READY'
              : `${Math.ceil(combat.reloadRemainingSec)}s`}
          </span>
        </div>
      )}

      {/* Top HUD Shell — guaranteed zero overflow at 360, 768, 1024, 1200, 1440, 1920 px */}
      <div
        className={`w-full box-border px-3 sm:px-5 pt-[max(12px,env(safe-area-inset-top))] transition-opacity duration-500 ${
          calmFaded && !settingsOpen && !showCombatStats ? 'opacity-65 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-3 w-full">
          {/* Left: compact nautical readout */}
          <div className="flex flex-col gap-2 min-w-0">
            <div
              className="flex flex-wrap items-baseline gap-x-3 sm:gap-x-5 gap-y-1 hud-text-shadow min-w-0"
              aria-live="polite"
              data-testid="hud-readout"
            >
              <div className="flex flex-col shrink-0">
                <span className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-white leading-none">
                  {speedDisplay}
                  <span className="text-[11px] font-sans font-medium text-white/80 ml-1 tracking-wider">KT</span>
                </span>
                <span className="text-[9px] sm:text-[10px] font-medium text-white/75 tracking-[0.14em] uppercase mt-0.5">
                  Speed
                </span>
              </div>

              <div className="flex flex-col shrink-0">
                <span className="font-mono tabular-nums text-lg sm:text-xl font-semibold text-white leading-none">
                  {headingDisplay}°
                  <span className="text-[11px] font-sans font-semibold text-[#f4d498] ml-1">{hud.cardinal}</span>
                </span>
                <span className="text-[9px] sm:text-[10px] font-medium text-white/75 tracking-[0.14em] uppercase mt-0.5">
                  Hdg
                </span>
              </div>

              <div className="flex flex-col shrink-0">
                <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-white/95 leading-none inline-flex items-center gap-1">
                  <span>{Math.round(hud.windKnots)}</span>
                  <span className="text-[10px] font-sans font-medium text-white/75">KT</span>
                  <svg
                    viewBox="0 0 16 16"
                    className="w-3 h-3 text-[#f4d498] shrink-0"
                    style={{ transform: `rotate(${Math.round(hud.windDeg)}deg)` }}
                    aria-hidden="true"
                  >
                    <path d="M8 1.5L12.5 13.5L8 10.6L3.5 13.5Z" fill="currentColor" />
                  </svg>
                </span>
                <span className="text-[9px] sm:text-[10px] font-medium text-white/75 tracking-[0.12em] uppercase mt-0.5 whitespace-nowrap">
                  {hud.weatherLabel}
                </span>
              </div>

              {hud.isFogOrStorm && (
                <div className="hidden md:flex flex-col shrink-0">
                  <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-white/95 leading-none">
                    {Math.round(hud.visibilityMeters)}
                    <span className="text-[10px] font-sans font-medium text-white/75 ml-0.5">M</span>
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-medium text-white/75 tracking-[0.12em] uppercase mt-0.5">
                    Vis
                  </span>
                </div>
              )}

              <div className="hidden sm:flex flex-col shrink-0">
                <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-white/95 leading-none">
                  {distDisplay}
                  <span className="text-[10px] font-sans font-medium text-white/75 ml-0.5">NM</span>
                </span>
                <span className="text-[9px] sm:text-[10px] font-medium text-white/75 tracking-[0.12em] uppercase mt-0.5">
                  Log
                </span>
              </div>
            </div>

            {/* Compact Hull HP & Cannon reload panel */}
            {showCombatStats && combat && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-[rgba(7,22,38,0.82)] border border-white/15 rounded-md px-2.5 sm:px-3 py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.34)] w-fit max-w-full">
                <div className="flex flex-col w-[104px] sm:w-[122px]">
                  <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.1em] uppercase mb-1">
                    <span className="inline-flex items-center gap-1 text-white/85">
                      <Heart
                        className={`w-3 h-3 ${combat.regenActive ? 'text-emerald-400 animate-pulse' : 'text-rose-400'}`}
                        aria-hidden="true"
                      />
                      HP
                    </span>
                    <span className={`font-mono tabular-nums ${combat.regenActive ? 'text-emerald-300' : 'text-white'}`}>
                      {combat.boatHp}/{combat.boatMaxHp}
                      {combat.regenActive ? '+' : ''}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hpPct > 55
                          ? combat.regenActive
                            ? 'bg-emerald-400'
                            : 'bg-sky-400'
                          : hpPct > 25
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col w-[104px] sm:w-[122px]">
                  <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.1em] uppercase mb-1">
                    <span className="inline-flex items-center gap-1 text-white/85">
                      <Crosshair className="w-3 h-3 text-[#f4d498]" aria-hidden="true" />
                      Cannon
                    </span>
                    <span className={`font-mono tabular-nums ${combat.ammo > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {combat.ammo > 0 ? 'READY' : `${combat.reloadRemainingSec.toFixed(1)}s`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 ${
                        combat.ammo > 0 ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${reloadPct}%` }}
                    />
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-2.5 text-[10px] uppercase tracking-[0.1em] text-white/75">
                  <span>
                    Dodged <strong className="font-mono text-emerald-300">{combat.dodgedCount}</strong>
                  </span>
                  {combat.killsCount > 0 && (
                    <span>
                      Slain <strong className="font-mono text-[#f4d498]">{combat.killsCount}</strong>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Center boss bar (single DOM node — col 2 on xl+, spans cleanly beneath header on <1280px) */}
          {monsterVisible && (
            <div className="order-3 xl:order-2 col-span-2 xl:col-span-1 flex justify-center min-w-0 mt-1 xl:mt-0">
              {bossBarContent}
            </div>
          )}

          {/* Right: minimal utility buttons — ALWAYS inside viewport! */}
          <div className="order-2 xl:order-3 pointer-events-auto flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Sound ship horn"
              title="Horn (Space)"
              onClick={(e) => {
                e.currentTarget.blur();
                props.onHorn();
              }}
              className="hidden sm:flex w-10 h-10 rounded-md bg-[rgba(7,22,38,0.72)] hover:bg-[rgba(12,34,58,0.9)] border border-white/15 text-white items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Wind className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="settings-toggle-btn"
              aria-expanded={settingsOpen}
              aria-label="Free Sail & Settings"
              title="Free Sail & Settings (H)"
              onClick={(e) => {
                e.currentTarget.blur();
                props.onToggleSettings();
              }}
              className={`w-10 h-10 rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                settingsOpen
                  ? 'bg-[#f4d498] border-[#f4d498] text-[#0a2239]'
                  : 'bg-[rgba(7,22,38,0.72)] hover:bg-[rgba(12,34,58,0.9)] border-white/15 text-white'
              }`}
            >
              {settingsOpen ? <X className="w-4 h-4" aria-hidden="true" /> : <Settings className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="pause-btn"
              aria-label={gameState === 'paused' ? 'Resume voyage' : 'Pause voyage'}
              title="Pause (P / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                if (gameState === 'paused') props.onResume();
                else props.onPause();
              }}
              className="w-10 h-10 rounded-md bg-[rgba(7,22,38,0.72)] hover:bg-[rgba(12,34,58,0.9)] border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {gameState === 'paused' ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Settings / Free Sail popover drawer (keeps Weather/Sky/Sea/Camera accessible without cluttering HUD) */}
        {settingsOpen && (
          <div
            data-testid="settings-drawer"
            role="region"
            aria-label="Free Sail and Settings"
            className="pointer-events-auto ml-auto mt-2 w-full max-w-[300px] rounded-md bg-[rgba(7,22,38,0.92)] border border-white/20 p-3.5 shadow-[0_14px_38px_rgba(0,0,0,0.5)] flex flex-col gap-3"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[#f4d498]">
                Free Sail &amp; Settings
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  onClick={props.onToggleMute}
                  className="p-1.5 rounded bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label="Reset boat position"
                  onClick={props.onRestart}
                  className="p-1.5 rounded bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">Camera View</div>
              <div className="grid grid-cols-4 gap-1">
                {CAMERA_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => props.onCameraModeChange(opt.id)}
                    className={`py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                      cameraMode === opt.id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'bg-white/10 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">Sea State</div>
              <div className="grid grid-cols-3 gap-1">
                {SEA_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => props.onSeaStateChange(id)}
                    className={`py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                      seaState === id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'bg-white/10 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {SEA_PRESETS[id].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">Weather</div>
              <div className="flex flex-wrap gap-1">
                {WEATHER_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => props.onWeatherModeChange(id)}
                    className={`px-2 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                      weatherMode === id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'bg-white/10 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {id === 'auto' ? 'Auto' : WEATHER_PRESETS[id].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">Sky Time</div>
              <div className="grid grid-cols-4 gap-1">
                {TIME_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => props.onTimeOfDayChange(id)}
                    className={`py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                      timeOfDay === id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'bg-white/10 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {ATMOSPHERE_PRESETS[id].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Center action callout pill */}
      {isPlayable && combat && combat.calloutAlpha > 0.02 && combat.calloutText && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 pointer-events-none z-20 max-w-[92vw] ${
            monsterVisible ? 'top-48 xl:top-24' : 'top-32 xl:top-24'
          }`}
          style={{ opacity: combat.calloutAlpha }}
          aria-live="assertive"
        >
          <div className={`px-4 py-1.5 rounded-full border text-xs sm:text-sm font-semibold tracking-wider uppercase shadow-[0_8px_24px_rgba(0,0,0,0.4)] whitespace-nowrap ${calloutToneClass}`}>
            {combat.calloutText}
          </div>
        </div>
      )}

      {/* Bottom safe area: compact touch controls (coarse pointer or < 1024px) + combat hint */}
      <div className="flex flex-col items-center gap-2 pb-[max(12px,env(safe-area-inset-bottom))] px-[max(8px,env(safe-area-inset-left))]">
        {isPlayable && monsterActive && (
          <p className="hidden lg:block text-[11px] text-white/90 tracking-wide hud-text-shadow px-2.5 py-0.5 rounded bg-[rgba(4,16,30,0.38)]">
            Aim &amp; Click / F Fire (30s reload) · A/D Turn to Dodge Meteor · Right-Drag Look
          </p>
        )}

        {isPlayable && (
          <div
            className={`w-full justify-between items-end gap-1 ${isTouchDevice ? 'flex' : 'flex lg:hidden'}`}
          >
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                aria-label="Steer left"
                {...bindHold('left')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors shrink-0 ${
                  touchState.left
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.76)] text-white border-white/20'
                }`}
              >
                L
              </button>
              <button
                type="button"
                aria-label="Steer right"
                {...bindHold('right')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors shrink-0 ${
                  touchState.right
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.76)] text-white border-white/20'
                }`}
              >
                R
              </button>
              <button
                type="button"
                aria-label="Sound horn"
                onPointerDown={(e) => {
                  e.preventDefault();
                  props.onHorn();
                }}
                className="w-11 h-11 rounded-md border bg-[rgba(7,22,38,0.76)] text-[#f4d498] border-white/20 flex items-center justify-center shrink-0"
              >
                <Wind className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-1">
              {monsterActive && (
                <button
                  type="button"
                  aria-label="Fire cannon"
                  disabled={!combat || combat.ammo <= 0 || combat.boatSunk}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    props.onFireShot();
                  }}
                  className={`min-w-[44px] px-2 h-11 rounded-md border text-[11px] font-bold tracking-wide transition-colors shrink-0 ${
                    combat && combat.ammo > 0
                      ? 'bg-emerald-500 text-[#052018] border-emerald-300'
                      : 'bg-[rgba(7,22,38,0.72)] text-amber-300 border-amber-400/35'
                  }`}
                >
                  {combat && combat.ammo > 0 ? 'FIRE' : `${Math.ceil(combat?.reloadRemainingSec ?? 0)}s`}
                </button>
              )}
              <button
                type="button"
                aria-label="Boost speed"
                {...bindHold('boost')}
                className={`w-11 h-11 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                  touchState.boost
                    ? 'bg-amber-400 text-[#1b1405] border-amber-200'
                    : 'bg-[rgba(7,22,38,0.76)] text-amber-300 border-white/20'
                }`}
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Reverse throttle"
                {...bindHold('rev')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors shrink-0 ${
                  touchState.rev
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.76)] text-white border-white/20'
                }`}
              >
                Rev
              </button>
              <button
                type="button"
                aria-label="Forward throttle"
                {...bindHold('fwd')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors shrink-0 ${
                  touchState.fwd
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.76)] text-white border-white/20'
                }`}
              >
                Go
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Hull Breached / Game Over Modal Card */}
      {gameState === 'gameover' && (
        <div
          className="fixed inset-0 pointer-events-auto flex items-center justify-center bg-[rgba(24,6,10,0.62)] p-4 z-30"
          role="dialog"
          aria-modal="true"
          aria-label="Hull breached"
        >
          <div className="w-full max-w-sm rounded-lg bg-[#180d14] border border-rose-400/40 p-7 text-center shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
            <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto mb-2" aria-hidden="true" />
            <h2 className="font-display text-4xl font-semibold text-[#fbf7ef] tracking-wide">
              Hull Breached
            </h2>
            <p className="text-xs text-rose-100/75 tracking-wider mt-1.5">
              Turn sharply as ice meteors approach to dodge and slowly restore hull health.
            </p>
            <div className="flex flex-col gap-2.5 mt-6">
              <button
                type="button"
                onClick={props.onRepairBoat}
                className="w-full py-2.5 rounded-md bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] font-semibold text-sm tracking-wide cursor-pointer transition-colors"
              >
                Repair &amp; Retry
              </button>
              <button
                type="button"
                onClick={() => {
                  props.onRepairBoat();
                  if (monsterActive) props.onToggleMonster();
                }}
                className="w-full py-2.5 rounded-md bg-white/10 hover:bg-white/15 text-white font-medium text-sm cursor-pointer transition-colors"
              >
                Dismiss Monster &amp; Sail
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal Card */}
      {gameState === 'paused' && (
        <div
          className="fixed inset-0 pointer-events-auto flex items-center justify-center bg-[rgba(4,14,26,0.56)] p-4 z-30"
          role="dialog"
          aria-modal="true"
          aria-label="Voyage paused"
        >
          <div className="w-full max-w-sm rounded-lg bg-[#0b2036] border border-white/15 p-7 text-center shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
            <h2 className="font-display text-4xl font-semibold text-[#fbf7ef] tracking-wide">
              Paused
            </h2>
            <p className="text-xs text-white/65 tracking-wider mt-1.5">
              Hold position across the open sea
            </p>

            <div className="grid grid-cols-2 gap-4 my-6 py-4 border-y border-white/10">
              <div>
                <div className="font-mono tabular-nums text-2xl font-semibold text-white">
                  {distDisplay}
                </div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-white/60 mt-1">
                  Nautical Miles
                </div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-2xl font-semibold text-white">
                  {headingDisplay}° {hud.cardinal}
                </div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-white/60 mt-1">
                  Heading
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={props.onResume}
                className="w-full py-2.5 rounded-md bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] font-semibold text-sm tracking-wide cursor-pointer transition-colors"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  props.onRestart();
                  props.onResume();
                }}
                className="w-full py-2.5 rounded-md bg-white/10 hover:bg-white/15 text-white font-medium text-sm cursor-pointer transition-colors"
              >
                Reset Boat
              </button>
              <button
                type="button"
                onClick={props.onReturnTitle}
                className="w-full py-2 text-xs text-white/70 hover:text-white cursor-pointer transition-colors"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
