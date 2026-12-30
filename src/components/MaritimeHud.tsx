import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Skull,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  SEA_PRESETS,
  type CameraMode,
  type GamePhase,
  type HudSnapshot,
  type SeaState,
  type TimeOfDay,
  type WeatherMode,
} from '../game/types';
import { ATMOSPHERE_PRESETS } from '../game/atmosphere';
import { WEATHER_PRESETS } from '../game/weather';

interface MaritimeHudProps {
  phase: GamePhase;
  hud: HudSnapshot;
  seaState: SeaState;
  timeOfDay: TimeOfDay;
  weatherMode: WeatherMode;
  cameraMode: CameraMode;
  muted: boolean;
  dockOpen: boolean;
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
  onToggleDock: () => void;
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
    phase,
    hud,
    seaState,
    timeOfDay,
    weatherMode,
    cameraMode,
    muted,
    dockOpen,
    aimLocked,
  } = props;

  const combat = hud.combat;
  const monsterActive =
    combat !== undefined &&
    (combat.monsterPhase === 'spawning' || combat.monsterPhase === 'active');
  const monsterVisible = combat !== undefined && combat.monsterPhase !== 'inactive';
  const showCombatStats =
    combat !== undefined &&
    (monsterVisible || combat.boatHp < combat.boatMaxHp || combat.reloadRemainingSec > 0 || combat.killsCount > 0);

  // Zero-re-render floating crosshair tracker when aiming at the sea monster
  const crosshairRef = useRef<HTMLDivElement | null>(null);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const [pointerSeen, setPointerSeen] = useState(false);

  useEffect(() => {
    if (!monsterActive || phase !== 'playing') {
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
  }, [monsterActive, phase]);

  useEffect(() => {
    if (pointerSeen && crosshairRef.current) {
      crosshairRef.current.style.transform = `translate3d(${lastMouseRef.current.x}px, ${lastMouseRef.current.y}px, 0)`;
    }
  }, [pointerSeen]);

  // Track active pointer-held mobile helm buttons
  const [touchState, setTouchState] = useState({ fwd: false, rev: false, left: false, right: false });
  const touchRef = useRef(touchState);

  const emitTouch = useCallback(
    (next: { fwd: boolean; rev: boolean; left: boolean; right: boolean }) => {
      touchRef.current = next;
      setTouchState(next);
      const thr = (next.fwd ? 1 : 0) - (next.rev ? 1 : 0);
      const str = (next.right ? 1 : 0) - (next.left ? 1 : 0);
      props.onTouchControl(thr, str, false);
    },
    [props],
  );

  // Clear touch state if phase leaves playing
  useEffect(() => {
    if (phase !== 'playing') {
      const zero = { fwd: false, rev: false, left: false, right: false };
      touchRef.current = zero;
      setTouchState(zero);
    }
  }, [phase]);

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

  if (phase === 'title') {
    return (
      <div className="fixed inset-0 pointer-events-none flex flex-col justify-between items-center px-6 py-10 sm:py-14 z-10">
        {/* Upper negative-space title lockup over serene sky */}
        <div className="flex flex-col items-center text-center mt-2 sm:mt-4">
          <svg
            viewBox="0 0 360 88"
            className="w-[270px] sm:w-[360px] h-auto title-text-shadow"
            role="img"
            aria-label="Pelagic"
          >
            {/* Delicate maritime compass rose & wave line emblem */}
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

          <p className="mt-1 text-sm sm:text-base text-white/90 tracking-[0.22em] font-medium title-text-shadow">
            Endless Open Sea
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

        {/* Single flat borderless control hint in bottom safe margin */}
        <p className="text-[12px] sm:text-[13px] text-white/95 tracking-wide hud-text-shadow text-center px-3 py-1 rounded bg-[rgba(4,16,30,0.28)]">
          W/S Throttle · A/D Steer · Shift Boost · Space Horn · C Camera · H Controls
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
      ? 'bg-red-950/85 border-red-400/60 text-red-100'
      : combat?.calloutTone === 'good'
        ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-100'
        : combat?.calloutTone === 'warn'
          ? 'bg-amber-950/85 border-amber-400/60 text-amber-100'
          : 'bg-[rgba(7,22,38,0.85)] border-white/25 text-white';

  return (
    <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between">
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
      {phase === 'playing' && monsterActive && !combat?.boatSunk && pointerSeen && (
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

      {/* Top perimeter corner clusters — >90% clear unobstructed sea */}
      <div className="flex items-start justify-between px-4 sm:px-6 pt-4 sm:pt-5 gap-3">
        {/* Top-left nautical readout + Boat HP & Cannon Reload when in combat */}
        <div className="flex flex-col gap-2.5">
          <div
            className="flex items-baseline gap-4 sm:gap-6 hud-text-shadow"
            aria-live="polite"
            data-testid="hud-readout"
          >
          <div className="flex flex-col">
            <span className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-white leading-none">
              {speedDisplay}
              <span className="text-xs sm:text-sm font-sans font-medium text-white/80 ml-1 tracking-wider">
                KT
              </span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/75 tracking-[0.16em] uppercase mt-1">
              Speed
            </span>
          </div>

          <div className="flex flex-col">
            <span className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-white leading-none">
              {headingDisplay}°
              <span className="text-xs font-sans font-semibold text-[#f4d498] ml-1.5 tracking-wider">
                {hud.cardinal}
              </span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/75 tracking-[0.16em] uppercase mt-1">
              Heading
            </span>
          </div>

          <div className="flex flex-col">
            <span className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-white/95 leading-none inline-flex items-center gap-1.5">
              <span>{Math.round(hud.windKnots)}</span>
              <span className="text-[11px] font-sans font-medium text-white/75">KT</span>
              <svg
                viewBox="0 0 16 16"
                className="w-3.5 h-3.5 text-[#f4d498] shrink-0"
                style={{ transform: `rotate(${Math.round(hud.windDeg)}deg)` }}
                aria-hidden="true"
              >
                <path d="M8 1.5L12.5 13.5L8 10.6L3.5 13.5Z" fill="currentColor" />
              </svg>
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-white/75 tracking-[0.16em] uppercase mt-1">
              Wind · {hud.weatherLabel}
            </span>
          </div>

          {hud.isFogOrStorm && (
            <div className="hidden md:flex flex-col">
              <span className="font-mono tabular-nums text-xl font-semibold text-white/95 leading-none">
                {Math.round(hud.visibilityMeters)}
                <span className="text-xs font-sans font-medium text-white/75 ml-1">M</span>
              </span>
              <span className="text-[10px] font-medium text-white/75 tracking-[0.16em] uppercase mt-1">
                Visibility
              </span>
            </div>
          )}

          <div className="hidden sm:flex flex-col">
            <span className="font-mono tabular-nums text-xl font-semibold text-white/95 leading-none">
              {distDisplay}
              <span className="text-xs font-sans font-medium text-white/75 ml-1">NM</span>
            </span>
            <span className="text-[10px] font-medium text-white/75 tracking-[0.16em] uppercase mt-1">
              Logged
            </span>
          </div>
          </div>

          {/* Boat Hull HP & 30s Cannon Reload panel */}
          {showCombatStats && combat && (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 bg-[rgba(7,22,38,0.78)] border border-white/15 rounded-md px-3 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.34)] w-fit">
              <div className="flex flex-col min-w-[126px]">
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.12em] uppercase mb-1">
                  <span className="inline-flex items-center gap-1 text-white/85">
                    <Heart
                      className={`w-3 h-3 ${combat.regenActive ? 'text-emerald-400 animate-pulse' : 'text-rose-400'}`}
                      aria-hidden="true"
                    />
                    Hull HP
                  </span>
                  <span className={`font-mono tabular-nums ${combat.regenActive ? 'text-emerald-300' : 'text-white'}`}>
                    {combat.boatHp}/{combat.boatMaxHp}
                    {combat.regenActive ? ' +' : ''}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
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

              <div className="w-px h-7 bg-white/15" aria-hidden="true" />

              <div className="flex flex-col min-w-[128px]">
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.12em] uppercase mb-1">
                  <span className="inline-flex items-center gap-1 text-white/85">
                    <Crosshair className="w-3 h-3 text-[#f4d498]" aria-hidden="true" />
                    Cannon
                  </span>
                  <span className={`font-mono tabular-nums ${combat.ammo > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {combat.ammo > 0 ? 'READY' : `${combat.reloadRemainingSec.toFixed(1)}s`}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      combat.ammo > 0 ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${reloadPct}%` }}
                  />
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-3 text-[10px] uppercase tracking-[0.12em] text-white/75 pl-1">
                <span>
                  Dodged <strong className="font-mono text-emerald-300 ml-0.5">{combat.dodgedCount}</strong>
                </span>
                {combat.killsCount > 0 && (
                  <span>
                    Slain <strong className="font-mono text-[#f4d498] ml-0.5">{combat.killsCount}</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Top-center Monster Boss Health Bar (visible when Leviathan is spawned) */}
        {monsterVisible && combat && (
          <div className="hidden sm:flex flex-col items-center bg-[rgba(7,22,38,0.8)] border border-rose-400/35 rounded-md px-4 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.42)] min-w-[230px]">
            <div className="w-full flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.16em] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-sky-200">
                <Skull className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                Ice Creature
              </span>
              <span className="font-mono text-white/80 tabular-nums">
                {combat.monsterPhase === 'dead'
                  ? 'SLAIN'
                  : combat.monsterPhase === 'despawning'
                    ? 'LEAVING'
                    : `${combat.monsterDistanceMeters}m`}
              </span>
            </div>

            <div className="w-full flex items-center gap-1.5 mt-1.5" aria-label={`Monster health ${combat.monsterHp} of ${combat.monsterMaxHp}`}>
              {Array.from({ length: combat.monsterMaxHp }).map((_, idx) => (
                <div
                  key={idx}
                  className={`flex-1 h-2.5 rounded-sm border transition-all duration-200 ${
                    idx < combat.monsterHp
                      ? combat.isWindingUp
                        ? 'bg-orange-400 border-orange-200 shadow-[0_0_8px_rgba(251,146,60,0.8)]'
                        : 'bg-rose-500 border-rose-300/60'
                      : 'bg-white/10 border-white/10'
                  }`}
                />
              ))}
            </div>

            <div className="mt-1 flex items-center gap-2 text-[10px] font-medium tracking-wide">
              {combat.monsterPhase === 'active' && combat.isWindingUp && (
                <span className="text-sky-300 font-semibold animate-pulse">
                  Charging Meteor · {combat.attackPatternLabel}
                </span>
              )}
              {combat.monsterPhase === 'active' && !combat.isWindingUp && combat.incomingFishCount > 0 && (
                <span className="text-amber-300 font-semibold">
                  Meteor Incoming! Turn ({combat.nearestFishEtaSec?.toFixed(1)}s)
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
        )}

        {/* Top-right compact utility square icon buttons + Monster Spawner toggle button */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            data-testid="monster-spawner-btn"
            aria-pressed={monsterActive}
            title={monsterActive ? 'Click again to send the monster away' : 'Spawn the sea monster'}
            onClick={(e) => {
              e.currentTarget.blur();
              props.onToggleMonster();
            }}
            className={`h-10 px-3 rounded-md border text-xs font-semibold tracking-wide flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(0,0,0,0.3)] ${
              monsterActive
                ? 'bg-rose-600/90 hover:bg-rose-500 border-rose-300/60 text-white'
                : 'bg-[rgba(7,22,38,0.78)] hover:bg-[rgba(24,48,74,0.92)] border-[#f4d498]/45 text-[#f4d498]'
            }`}
          >
            <Skull className={`w-4 h-4 shrink-0 ${monsterActive ? 'animate-pulse' : ''}`} aria-hidden="true" />
            <span>Monster Spawner</span>
            {monsterActive && (
              <span className="hidden md:inline text-[10px] font-normal text-rose-100/90 border-l border-white/25 pl-1.5">
                Dismiss
              </span>
            )}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Sound ship horn"
            title="Horn (Space)"
            onClick={(e) => {
              e.currentTarget.blur();
              props.onHorn();
            }}
            className="w-10 h-10 rounded-md bg-[rgba(7,22,38,0.68)] hover:bg-[rgba(12,34,58,0.86)] border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <Wind className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute ocean audio' : 'Mute ocean audio'}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            onClick={(e) => {
              e.currentTarget.blur();
              props.onToggleMute();
            }}
            className="w-10 h-10 rounded-md bg-[rgba(7,22,38,0.68)] hover:bg-[rgba(12,34,58,0.86)] border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Reset boat position"
            title="Reset Position (R)"
            onClick={(e) => {
              e.currentTarget.blur();
              props.onRestart();
            }}
            className="w-10 h-10 rounded-md bg-[rgba(7,22,38,0.68)] hover:bg-[rgba(12,34,58,0.86)] border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={phase === 'paused' ? 'Resume voyage' : 'Pause voyage'}
            title="Pause (P / Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              if (phase === 'paused') props.onResume();
              else props.onPause();
            }}
            className="w-10 h-10 rounded-md bg-[rgba(7,22,38,0.68)] hover:bg-[rgba(12,34,58,0.86)] border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {phase === 'paused' ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Center action callout pill */}
      {phase === 'playing' && combat && combat.calloutAlpha > 0.02 && combat.calloutText && (
        <div
          className="fixed top-28 sm:top-24 left-1/2 -translate-x-1/2 pointer-events-none z-20"
          style={{ opacity: combat.calloutAlpha }}
          aria-live="assertive"
        >
          <div className={`px-4 py-1.5 rounded-full border text-xs sm:text-sm font-semibold tracking-wider uppercase shadow-[0_8px_24px_rgba(0,0,0,0.4)] whitespace-nowrap ${calloutToneClass}`}>
            {combat.calloutText}
          </div>
        </div>
      )}

      {/* Compact mobile monster bar */}
      {phase === 'playing' && monsterVisible && combat && (
        <div className="sm:hidden fixed top-24 left-1/2 -translate-x-1/2 pointer-events-none z-10 flex flex-col items-center bg-[rgba(7,22,38,0.82)] border border-rose-400/35 rounded-md px-3 py-1.5 min-w-[180px]">
          <div className="w-full flex justify-between text-[10px] uppercase tracking-wider font-semibold text-sky-200">
            <span>Ice Creature</span>
            <span className="font-mono">{combat.monsterHp}/{combat.monsterMaxHp}</span>
          </div>
          <div className="w-full flex gap-1 mt-1">
            {Array.from({ length: combat.monsterMaxHp }).map((_, idx) => (
              <div
                key={idx}
                className={`flex-1 h-2 rounded-sm ${idx < combat.monsterHp ? 'bg-rose-500' : 'bg-white/15'}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Bottom area: compact mobile helm buttons (touch/narrow viewports) + collapsible control dock */}
      <div className="flex flex-col items-center gap-2 pb-3 sm:pb-4 px-3">
        {/* Subtle desktop combat quick-hint when monster active */}
        {phase === 'playing' && monsterActive && (
          <p className="hidden md:block text-[11px] text-white/90 tracking-wide hud-text-shadow px-2.5 py-0.5 rounded bg-[rgba(4,16,30,0.38)]">
            Aim &amp; Click / F Fire (30s reload) · A/D Turn to Dodge Meteor · Right-Drag Look
          </p>
        )}

        {/* Touch-friendly helm controls visible only on narrow/touch screens */}
        {phase === 'playing' && (
          <div className="w-full flex justify-between items-end md:hidden px-1">
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Steer left"
                {...bindHold('left')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors ${
                  touchState.left
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.72)] text-white border-white/20'
                }`}
              >
                L
              </button>
              <button
                type="button"
                aria-label="Steer right"
                {...bindHold('right')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors ${
                  touchState.right
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.72)] text-white border-white/20'
                }`}
              >
                R
              </button>
            </div>
            <div className="pointer-events-auto flex items-center gap-1.5">
              {monsterActive && (
                <button
                  type="button"
                  aria-label="Fire cannon"
                  disabled={!combat || combat.ammo <= 0 || combat.boatSunk}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    props.onFireShot();
                  }}
                  className={`px-3 h-11 rounded-md border text-xs font-bold tracking-wider transition-colors ${
                    combat && combat.ammo > 0
                      ? 'bg-emerald-500 text-[#052018] border-emerald-300'
                      : 'bg-[rgba(7,22,38,0.68)] text-amber-300 border-amber-400/35'
                  }`}
                >
                  {combat && combat.ammo > 0 ? 'FIRE' : `${Math.ceil(combat?.reloadRemainingSec ?? 0)}s`}
                </button>
              )}
              <button
                type="button"
                aria-label="Reverse throttle"
                {...bindHold('rev')}
                className={`w-11 h-11 rounded-md border text-xs font-semibold transition-colors ${
                  touchState.rev
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.72)] text-white border-white/20'
                }`}
              >
                Rev
              </button>
              <button
                type="button"
                aria-label="Forward throttle"
                {...bindHold('fwd')}
                className={`w-13 h-11 rounded-md border text-xs font-semibold transition-colors ${
                  touchState.fwd
                    ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498]'
                    : 'bg-[rgba(7,22,38,0.72)] text-white border-white/20'
                }`}
              >
                Go
              </button>
            </div>
          </div>
        )}

        {/* Unified collapsible bottom control dock (zero side-panel clutter, no backdrop-filter) */}
        <div className="pointer-events-auto flex flex-col items-center max-w-[96vw]">
          <button
            type="button"
            tabIndex={-1}
            aria-expanded={dockOpen}
            aria-label={dockOpen ? 'Hide controls dock' : 'Show controls dock'}
            onClick={(e) => {
              e.currentTarget.blur();
              props.onToggleDock();
            }}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-md bg-[rgba(7,22,38,0.78)] hover:bg-[rgba(12,34,58,0.9)] border border-b-0 border-white/15 text-[11px] font-medium text-white/85 tracking-wide cursor-pointer whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{dockOpen ? 'Hide Controls' : 'Controls'}</span>
          </button>

          {dockOpen && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-3 sm:px-5 py-2.5 rounded-md bg-[rgba(7,22,38,0.84)] border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.38)]">
              {/* Camera segmented control */}
              <div className="flex items-center gap-1" role="group" aria-label="Camera angle">
                <span className="text-[10px] uppercase tracking-[0.14em] text-white/60 mr-0.5 hidden lg:inline">
                  View
                </span>
                {CAMERA_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      props.onCameraModeChange(opt.id);
                    }}
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraMode === opt.id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="hidden md:block w-px h-5 bg-white/15" aria-hidden="true" />

              {/* Sea State segmented control */}
              <div className="flex items-center gap-1" role="group" aria-label="Sea state">
                <span className="text-[10px] uppercase tracking-[0.14em] text-white/60 mr-0.5 hidden lg:inline">
                  Sea
                </span>
                {SEA_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      props.onSeaStateChange(id);
                    }}
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      seaState === id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {SEA_PRESETS[id].label}
                  </button>
                ))}
              </div>

              <div className="hidden md:block w-px h-5 bg-white/15" aria-hidden="true" />

              {/* Dynamic Weather segmented control */}
              <div className="flex items-center gap-1" role="group" aria-label="Weather condition">
                <span className="text-[10px] uppercase tracking-[0.14em] text-white/60 mr-0.5 hidden lg:inline">
                  Weather
                </span>
                {WEATHER_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      props.onWeatherModeChange(id);
                    }}
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      weatherMode === id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {id === 'auto' ? 'Auto' : WEATHER_PRESETS[id].label}
                  </button>
                ))}
              </div>

              <div className="hidden md:block w-px h-5 bg-white/15" aria-hidden="true" />

              {/* Time of Day segmented control */}
              <div className="flex items-center gap-1" role="group" aria-label="Time of day">
                <span className="text-[10px] uppercase tracking-[0.14em] text-white/60 mr-0.5 hidden lg:inline">
                  Sky
                </span>
                {TIME_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      props.onTimeOfDayChange(id);
                    }}
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      timeOfDay === id
                        ? 'bg-[#f4d498] text-[#0a2239]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {ATMOSPHERE_PRESETS[id].label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hull Breached / Boat Sunk Modal Card */}
      {phase === 'playing' && combat?.boatSunk && (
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
      {phase === 'paused' && (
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
