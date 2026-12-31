import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Crosshair,
  Heart,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  Skull,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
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
  shakeScale: number;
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
  onFirePort: () => void;
  onFireStarboard: () => void;
  onSetTouchRepair: (holding: boolean) => void;
  onRepairBoat: () => void;
  onShakeScaleChange: (scale: number) => void;
  onSeaStateChange: (s: SeaState) => void;
  onTimeOfDayChange: (t: TimeOfDay) => void;
  onWeatherModeChange: (w: WeatherMode) => void;
  onCameraModeChange: (c: CameraMode) => void;
  onToggleMute: () => void;
  onToggleSettings: () => void;
  onReplayOpening?: () => void;
  onDockPort?: (islandId: string) => void;
  onOpenChart?: () => void;
  onTouchControl: (throttle: number, steer: number, boost: boolean, brace?: boolean) => void;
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
    shakeScale,
    settingsOpen,
    aimLocked,
  } = props;

  const isPlayable = gameState === 'sailing' || gameState === 'combat';
  const combat = hud.combat;
  const p1 = combat?.phase1;
  const monsterActive =
    combat !== undefined &&
    (combat.monsterPhase === 'spawning' || combat.monsterPhase === 'active');
  const monsterVisible = combat !== undefined && combat.monsterPhase !== 'inactive';
  const showCombatStats =
    combat !== undefined &&
    (monsterVisible ||
      combat.boatHp < combat.boatMaxHp ||
      combat.reloadRemainingSec > 0 ||
      combat.killsCount > 0 ||
      (p1 !== undefined && (p1.resolve > 0 || p1.portReloadRemaining > 0 || p1.starboardReloadRemaining > 0)));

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

  // Track active pointer-held touch controls (with Boost & Brace)
  const [touchState, setTouchState] = useState({
    fwd: false,
    rev: false,
    left: false,
    right: false,
    boost: false,
    brace: false,
  });
  const [touchRepairHeld, setTouchRepairHeld] = useState(false);
  const touchRef = useRef(touchState);

  const emitTouch = useCallback(
    (next: typeof touchState) => {
      touchRef.current = next;
      setTouchState(next);
      const thr = (next.fwd ? 1 : 0) - (next.rev ? 1 : 0);
      const str = (next.right ? 1 : 0) - (next.left ? 1 : 0);
      props.onTouchControl(thr, str, next.boost, next.brace);
    },
    [props],
  );

  useEffect(() => {
    if (!isPlayable) {
      const zero = { fwd: false, rev: false, left: false, right: false, boost: false, brace: false };
      touchRef.current = zero;
      setTouchState(zero);
      setTouchRepairHeld(false);
      props.onSetTouchRepair(false);
    }
  }, [isPlayable, props.onSetTouchRepair]);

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

  if (gameState === 'cutscene') {
    return null;
  }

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
  const reloadRatio = combat
    ? combat.ammo > 0
      ? 1
      : Math.max(0, Math.min(1, (combat.reloadDurationSec - combat.reloadRemainingSec) / Math.max(0.01, combat.reloadDurationSec)))
    : 1;
  const reloadPct = reloadRatio * 100;
  const bowInGoldWindow =
    p1 !== undefined &&
    combat !== undefined &&
    combat.ammo <= 0 &&
    !p1.bowPerfectAttempted &&
    reloadRatio >= p1.bowPerfectStart &&
    reloadRatio <= p1.bowPerfectEnd;
  const bowChargePct = p1 ? Math.round(p1.bowChargeRatio * 100) : 0;
  const portPct = p1
    ? p1.portReloadRemaining <= 0
      ? 100
      : Math.max(0, Math.min(100, (1 - p1.portReloadRemaining / Math.max(0.01, p1.portReloadDuration)) * 100))
    : 100;
  const stbdPct = p1
    ? p1.starboardReloadRemaining <= 0
      ? 100
      : Math.max(0, Math.min(100, (1 - p1.starboardReloadRemaining / Math.max(0.01, p1.starboardReloadDuration)) * 100))
    : 100;
  const resolveVal = p1?.resolve ?? 0;
  const resolveMax = p1?.resolveMax ?? 100;
  const resolveRatio = Math.max(0, Math.min(1, resolveVal / Math.max(1, resolveMax)));
  const bossHpPct = combat ? Math.max(0, Math.min(100, (combat.monsterHp / Math.max(1, combat.monsterMaxHp)) * 100)) : 0;
  const ringCircumference = 2 * Math.PI * 20;
  const ringOffset = ringCircumference * (1 - reloadPct / 100);
  const goldStart = p1?.bowPerfectStart ?? 0.62;
  const goldEnd = p1?.bowPerfectEnd ?? 0.84;
  const goldArcLen = ringCircumference * (goldEnd - goldStart);
  const goldArcOffset = -ringCircumference * goldStart;
  const reducedMotion = shakeScale <= 0.01;
  const bellCardOpacity =
    p1 && p1.bellOverlayTimer > 0
      ? Math.min(1, p1.bellOverlayTimer / 0.25, (1.45 - p1.bellOverlayTimer + 0.14) / 0.14)
      : 0;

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
      className="flex flex-col items-center bg-[rgba(7,22,38,0.86)] border border-sky-400/35 rounded-md px-3 sm:px-4 py-1.5 sm:py-2 shadow-[0_8px_24px_rgba(0,0,0,0.42)] w-full max-w-[290px]"
    >
      <div className="w-full flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.14em] font-semibold">
        <span className="inline-flex items-center gap-1.5 text-sky-200 truncate">
          <Skull className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          The Hoarfather
          {p1 && (
            <span className="text-[9px] font-mono text-[#f4d498] font-normal ml-0.5">
              P{p1.bossStage}
            </span>
          )}
        </span>
        <span className="font-mono text-white/85 tabular-nums shrink-0">
          {combat.monsterPhase === 'dead'
            ? 'DEFEATED'
            : combat.monsterPhase === 'despawning'
              ? 'FREED'
              : `${combat.monsterHp}/${combat.monsterMaxHp}`}
        </span>
      </div>

      {p1 && p1.bossStage === 3 && (
        <div className="w-full flex items-center justify-between gap-2 mt-1 text-[9px] font-mono uppercase tracking-wider text-amber-200">
          <span>Harpoons</span>
          <div className="flex gap-1">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`w-3.5 h-1.5 rounded-sm border ${
                  idx < p1.harpoonHits
                    ? 'bg-emerald-400 border-emerald-200'
                    : 'bg-[#fde047] border-yellow-100 animate-pulse'
                }`}
              />
            ))}
          </div>
          <span>{p1.harpoonHits}/3</span>
        </div>
      )}

      <div
        className="w-full h-2.5 mt-1.5 rounded-sm bg-white/10 border border-white/15 overflow-hidden relative"
        aria-label={`Monster health ${combat.monsterHp} of ${combat.monsterMaxHp}`}
      >
        <div
          className={`h-full transition-all duration-150 ${
            combat.isWindingUp
              ? 'bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-300 shadow-[0_0_12px_rgba(251,146,60,0.85)]'
              : 'bg-gradient-to-r from-rose-600 via-rose-500 to-sky-400'
          }`}
          style={{ width: `${bossHpPct}%` }}
        />
      </div>

      <div className="mt-1 flex items-center justify-between w-full text-[10px] font-medium tracking-wide">
        <span className="truncate">
          {combat.monsterPhase === 'active' && combat.isWindingUp && (
            <span className={`text-amber-300 font-semibold ${reducedMotion ? '' : 'animate-pulse'}`}>
              Shoot Mouth! · {combat.attackPatternLabel}
            </span>
          )}
          {combat.monsterPhase === 'active' && !combat.isWindingUp && combat.incomingFishCount > 0 && (
            <span className="text-sky-300 font-semibold">
              Meteor · {combat.nearestFishEtaSec?.toFixed(1)}s
            </span>
          )}
          {combat.monsterPhase === 'active' && !combat.isWindingUp && combat.incomingFishCount === 0 && (
            <span className="text-white/70 font-mono tabular-nums">
              Next {combat.throwCooldownSec.toFixed(1)}s
            </span>
          )}
          {combat.monsterPhase === 'spawning' && (
            <span className="text-teal-300">Surfacing...</span>
          )}
        </span>
        <span className="font-mono text-white/60 tabular-nums shrink-0 ml-2">
          {combat.monsterDistanceMeters}m
        </span>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between overflow-hidden">
      {/* Subtle hit vignette / repair glow / brace shield / lens water droplets */}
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
      {p1 && p1.bracing && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 70px 10px rgba(244, 212, 152, 0.24)',
          }}
          aria-hidden="true"
        />
      )}
      {combat && combat.regenActive && (
        <div
          className={`fixed inset-0 pointer-events-none ${reducedMotion ? '' : 'animate-pulse'}`}
          style={{
            boxShadow: 'inset 0 0 70px 10px rgba(16, 185, 129, 0.28)',
          }}
          aria-hidden="true"
        />
      )}
      {p1 && p1.lensBeadsAlpha > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none z-10 overflow-hidden"
          style={{ opacity: p1.lensBeadsAlpha * 0.65 }}
          aria-hidden="true"
        >
          {[
            'top-[12%] left-[8%] w-3 h-4',
            'top-[22%] left-[15%] w-2 h-2.5',
            'top-[18%] right-[11%] w-3.5 h-5',
            'top-[34%] right-[7%] w-2 h-3',
            'bottom-[28%] left-[10%] w-2.5 h-3.5',
            'bottom-[20%] right-[14%] w-3 h-4',
            'top-[9%] left-[44%] w-2 h-2',
            'bottom-[16%] left-[38%] w-1.5 h-2.5',
          ].map((cls, i) => (
            <span
              key={i}
              className={`absolute rounded-full bg-white/25 border border-white/40 shadow-[inset_0_1px_2px_rgba(255,255,255,0.75)] ${cls}`}
            />
          ))}
        </div>
      )}

      {/* Full-Resolve Frost Bell Overlay — SHATTERTIDE (ink vignette, radial speedlines, brush card) */}
      {p1 && p1.bellOverlayTimer > 0 && (
        <div
          data-testid="resolve-bell-overlay"
          className="fixed inset-0 pointer-events-none z-30 flex items-center justify-center overflow-hidden"
          style={{ opacity: bellCardOpacity }}
          aria-live="assertive"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, rgba(14,165,233,0.0) 32%, rgba(4,12,24,0.82) 100%)',
            }}
          />
          {!reducedMotion && (
            <svg viewBox="0 0 800 450" className="absolute inset-0 w-full h-full opacity-55" preserveAspectRatio="xMidYMid slice">
              {Array.from({ length: 24 }).map((_, idx) => {
                const ang = (idx / 24) * Math.PI * 2;
                const x1 = 400 + Math.cos(ang) * 145;
                const y1 = 225 + Math.sin(ang) * 90;
                const x2 = 400 + Math.cos(ang) * 520;
                const y2 = 225 + Math.sin(ang) * 380;
                return (
                  <line
                    key={idx}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={idx % 2 === 0 ? '#e0f2fe' : '#f4d498'}
                    strokeWidth={idx % 3 === 0 ? 3.5 : 1.5}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>
          )}
          <div
            className="relative px-7 py-4 bg-[rgba(5,16,30,0.92)] border-2 border-[#f4d498]/85 shadow-[0_18px_60px_rgba(0,0,0,0.75)] flex items-center gap-4"
            style={{ transform: 'skewX(-6deg) rotate(-1.5deg)' }}
          >
            <svg viewBox="0 0 56 56" className="w-12 h-12 shrink-0 text-sky-300">
              <path
                d="M28 8 C20 8 15 16 14 28 L10 38 L46 38 L42 28 C41 16 36 8 28 8 Z"
                fill="rgba(56,189,248,0.28)"
                stroke="#f4d498"
                strokeWidth="2.5"
              />
              <circle cx="28" cy="43" r="4" fill="#f4d498" />
              <path d="M28 2 L28 8" stroke="#f4d498" strokeWidth="2.5" />
            </svg>
            <div className="flex flex-col">
              <span className="text-[10px] tracking-[0.26em] uppercase font-semibold text-sky-300">
                {p1.bellOverlaySub}
              </span>
              <span className="font-display text-4xl sm:text-5xl font-bold tracking-[0.1em] text-[#fbf7ef] leading-none drop-shadow-[0_3px_0_rgba(14,165,233,0.65)]">
                {p1.bellOverlayTitle}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Floating mouse aim crosshair reticle with gold perfect-reload zone */}
      {isPlayable && monsterActive && !combat?.boatSunk && pointerSeen && (
        <div
          ref={crosshairRef}
          className="fixed top-0 left-0 pointer-events-none z-20 -ml-7 -mt-7 flex flex-col items-center"
          style={{ willChange: 'transform' }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 56 56" className="w-14 h-14 drop-shadow-[0_0_4px_rgba(0,0,0,0.8)]">
            <circle cx="28" cy="28" r="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.5" />
            {combat.ammo <= 0 && !p1?.bowPerfectAttempted && (
              <circle
                cx="28"
                cy="28"
                r="20"
                fill="none"
                stroke="#f4d498"
                strokeWidth="4"
                strokeDasharray={`${goldArcLen} ${ringCircumference}`}
                strokeDashoffset={goldArcOffset}
                transform="rotate(-90 28 28)"
              />
            )}
            <circle
              cx="28"
              cy="28"
              r="20"
              fill="none"
              stroke={
                bowChargePct > 0
                  ? '#fde047'
                  : combat.ammo > 0
                    ? aimLocked
                      ? '#fde047'
                      : '#34d399'
                    : bowInGoldWindow
                      ? '#fde047'
                      : '#f97316'
              }
              strokeWidth="2.5"
              strokeDasharray={ringCircumference}
              strokeDashoffset={bowChargePct > 0 ? ringCircumference * (1 - bowChargePct / 100) : ringOffset}
              transform="rotate(-90 28 28)"
            />
            <line x1="28" y1="3" x2="28" y2="12" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <line x1="28" y1="44" x2="28" y2="53" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <line x1="3" y1="28" x2="12" y2="28" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <line x1="44" y1="28" x2="53" y2="28" stroke={aimLocked ? '#fde047' : '#ffffff'} strokeWidth="2" />
            <circle cx="28" cy="28" r={aimLocked ? 3.5 : 2} fill={aimLocked ? '#fde047' : '#ffffff'} />
          </svg>
          <span
            className={`mt-0.5 text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded bg-[rgba(4,16,30,0.82)] whitespace-nowrap ${
              bowChargePct > 0
                ? 'text-yellow-300'
                : bowInGoldWindow
                  ? 'text-[#fde047]'
                  : combat.ammo > 0
                    ? aimLocked
                      ? 'text-[#fde047]'
                      : 'text-emerald-300'
                    : 'text-amber-300'
            }`}
          >
            {bowChargePct > 0
              ? `CHARGE ${bowChargePct}%`
              : bowInGoldWindow
                ? 'GOLD! PRESS F'
                : combat.ammo > 0
                  ? aimLocked
                    ? 'LOCKED · FIRE'
                    : 'READY'
                  : `${combat.reloadRemainingSec.toFixed(1)}s`}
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

            {/* Compact Hull HP & Resolve strip on < lg screens (desktop uses bottom-left diegetic panel) */}
            {showCombatStats && combat && (
              <div className="flex lg:hidden flex-wrap items-center gap-x-2.5 gap-y-1 bg-[rgba(7,22,38,0.84)] border border-white/15 rounded-md px-2.5 py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.34)] w-fit max-w-full">
                <div className="flex flex-col w-[92px]">
                  <div className="flex items-center justify-between text-[9px] font-semibold tracking-[0.08em] uppercase mb-0.5">
                    <span className="inline-flex items-center gap-1 text-white/85">
                      <Heart className="w-2.5 h-2.5 text-rose-400" aria-hidden="true" />
                      HP
                    </span>
                    <span className="font-mono tabular-nums text-white">{combat.boatHp}/{combat.boatMaxHp}</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${hpPct > 55 ? 'bg-sky-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-rose-500'}`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>
                <div className="flex flex-col w-[82px]">
                  <div className="flex items-center justify-between text-[9px] font-semibold tracking-[0.08em] uppercase mb-0.5">
                    <span className="text-sky-300">Res</span>
                    <span className={`font-mono tabular-nums ${resolveVal >= 100 ? 'text-[#fde047]' : 'text-sky-200'}`}>
                      {resolveVal}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${resolveVal >= 100 ? 'bg-[#fde047]' : 'bg-sky-400'}`}
                      style={{ width: `${resolveRatio * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Center slot: Boss bar in combat, or compact Compass Ribbon during quiet sailing */}
          {monsterVisible ? (
            <div className="order-3 xl:order-2 col-span-2 xl:col-span-1 flex justify-center min-w-0 mt-1 xl:mt-0">
              {bossBarContent}
            </div>
          ) : (
            hud.world && (
              <div
                data-testid="compass-ribbon"
                className="order-3 xl:order-2 col-span-2 xl:col-span-1 flex flex-col items-center w-full min-w-0 mt-1 xl:mt-0"
              >
                <div className="relative w-full min-w-[240px] max-w-[340px] h-8 rounded-full bg-[rgba(7,22,38,0.72)] border border-[#f4d498]/35 overflow-hidden px-4 flex items-center justify-center">
                  <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#f4d498]/50 to-transparent" />
                  <span className="text-[9px] font-mono text-white/35 tracking-[0.2em]">
                    · · {hud.cardinal} · ·
                  </span>
                  {hud.world.compassMarkers.map((m) => {
                    const clamped = Math.max(-75, Math.min(75, m.relativeDeg));
                    const leftPct = 50 + (clamped / 75) * 44;
                    return (
                      <div
                        key={m.id}
                        title={`${m.label} (${m.distanceMeters}m)`}
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
                        style={{ left: `${leftPct}%` }}
                      >
                        <span
                          className="w-2 h-2 rounded-full border border-black/40"
                          style={{ backgroundColor: m.color }}
                        />
                        <span className="text-[7px] font-mono text-white/85 leading-none mt-0.5 whitespace-nowrap">
                          {m.distanceMeters < 999 ? `${m.distanceMeters}m` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {hud.world.activeEventLabel && (
                  <div className="mt-1 px-2.5 py-0.5 rounded bg-[rgba(7,22,38,0.8)] border border-emerald-400/40 text-[10px] font-mono text-emerald-200 whitespace-nowrap">
                    {hud.world.activeEventLabel} · {hud.world.activeEventDistance}m
                  </div>
                )}
                {hud.world.regionTwistActive && (
                  <div className="mt-1 px-2.5 py-0.5 rounded bg-amber-950/90 border border-amber-400/60 text-[10px] font-mono text-amber-200 whitespace-nowrap animate-pulse">
                    {hud.world.regionTwistActive}
                  </div>
                )}
                {!hud.world.activeEventLabel && !hud.world.regionTwistActive && hud.world.regionName && (
                  <div className="mt-0.5 text-[9px] font-mono uppercase tracking-[0.18em] text-[#f4d498]/85 whitespace-nowrap hud-text-shadow">
                    {hud.world.regionName}
                  </div>
                )}
              </div>
            )
          )}

          {/* Right: minimal utility buttons — ALWAYS inside viewport top-right! */}
          <div className="order-2 xl:order-3 xl:col-start-3 pointer-events-auto flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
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
              data-testid="chart-toggle-btn"
              aria-label="Open Sea Chart and Log"
              title="Chart & Folio (J)"
              onClick={(e) => {
                e.currentTarget.blur();
                props.onOpenChart?.();
              }}
              className="w-10 h-10 rounded-md bg-[rgba(7,22,38,0.72)] hover:bg-[rgba(12,34,58,0.9)] border border-white/15 text-[#f4d498] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <MapIcon className="w-4 h-4" aria-hidden="true" />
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
              <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">
                <label htmlFor="shake-slider">Screen Shake</label>
                <span className="font-mono text-[#f4d498] tabular-nums">{Math.round(shakeScale * 100)}%</span>
              </div>
              <input
                id="shake-slider"
                data-testid="shake-slider"
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={shakeScale}
                onChange={(e) => props.onShakeScaleChange(parseFloat(e.target.value))}
                className="w-full accent-[#f4d498] cursor-pointer"
              />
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

            {props.onReplayOpening && (
              <button
                type="button"
                data-testid="replay-opening-btn"
                onClick={() => {
                  props.onToggleSettings();
                  props.onReplayOpening?.();
                }}
                className="mt-1 w-full py-1.5 rounded border border-[#f4d498]/45 bg-white/5 hover:bg-white/12 text-[#f4d498] text-xs font-medium tracking-wide cursor-pointer transition-colors"
              >
                Replay Opening Cutscene
              </button>
            )}
          </div>
        )}
      </div>

      {/* Nearby harbor Dock prompt pill */}
      {isPlayable && !monsterActive && hud.world?.nearbyPortId && hud.world.nearbyPortName && props.onDockPort && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-28 lg:bottom-24 z-20 pointer-events-auto">
          <button
            type="button"
            data-testid="dock-prompt-btn"
            onClick={() => props.onDockPort?.(hud.world!.nearbyPortId!)}
            className="px-5 py-2.5 rounded-full bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] font-semibold text-xs uppercase tracking-[0.14em] shadow-[0_10px_28px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap"
          >
            Dock at {hud.world.nearbyPortName}
          </button>
        </div>
      )}

      {/* World event reward toast */}
      {isPlayable && hud.world && hud.world.rewardBannerAlpha > 0.02 && hud.world.rewardBanner && (
        <div
          className="fixed left-1/2 -translate-x-1/2 top-36 xl:top-28 pointer-events-none z-20"
          style={{ opacity: hud.world.rewardBannerAlpha }}
        >
          <div className="px-4 py-1.5 rounded-full bg-emerald-950/90 border border-emerald-400/60 text-emerald-100 text-xs font-semibold tracking-wider uppercase shadow-[0_8px_24px_rgba(0,0,0,0.4)] whitespace-nowrap">
            {hud.world.rewardBanner}
          </div>
        </div>
      )}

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

      {/* Bottom-left diegetic Ship Hull + Broadside (Q/E) + Bow Chaser (F) + Repair (T) panel (desktop lg+) */}
      {isPlayable && showCombatStats && combat && p1 && (
        <div
          data-testid="weapons-panel"
          className="hidden lg:flex fixed left-4 bottom-3 z-20 flex-col gap-2 bg-[rgba(7,22,38,0.86)] border border-[#f4d498]/30 rounded-md px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] w-[256px]"
        >
          {/* Hull HP + Ship silhouette + Port/Starboard 3-pip volleys */}
          <div className="flex items-center gap-2.5">
            {/* Port Broadside (Q) */}
            <div className="flex flex-col items-center gap-1 w-[58px]">
              <span className="text-[9px] font-mono font-bold text-white/80">Q PORT</span>
              <div className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      p1.portReloadRemaining <= 0
                        ? 'bg-[#f4d498] border-amber-200 shadow-[0_0_6px_rgba(244,212,152,0.75)]'
                        : 'bg-white/15 border-white/25'
                    }`}
                  />
                ))}
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden relative">
                <div
                  className="absolute inset-y-0 bg-[#f4d498]/45"
                  style={{ left: `${goldStart * 100}%`, width: `${(goldEnd - goldStart) * 100}%` }}
                />
                <div
                  className={`h-full relative ${p1.portReloadRemaining <= 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  style={{ width: `${portPct}%` }}
                />
              </div>
              <span className="text-[9px] font-mono tabular-nums text-white/70">
                {p1.portReloadRemaining <= 0 ? 'READY' : `${p1.portReloadRemaining.toFixed(1)}s`}
              </span>
            </div>

            {/* Center top-down hull silhouette with crack HP bar */}
            <div className="flex-1 flex flex-col items-center gap-1">
              <svg viewBox="0 0 40 52" className="w-8 h-10" aria-hidden="true">
                <path
                  d="M20 3 C29 14 32 28 29 46 L11 46 C8 28 11 14 20 3 Z"
                  fill={hpPct > 55 ? 'rgba(56,189,248,0.22)' : hpPct > 25 ? 'rgba(251,191,36,0.28)' : 'rgba(244,63,94,0.34)'}
                  stroke={p1.bracing ? '#fde047' : '#f4d498'}
                  strokeWidth={p1.bracing ? 2.6 : 1.6}
                />
                {hpPct < 70 && <path d="M16 24 L21 29 L18 35" stroke="#fca5a5" strokeWidth="1.5" fill="none" />}
                {hpPct < 40 && <path d="M25 18 L20 25 L26 32" stroke="#f87171" strokeWidth="1.8" fill="none" />}
              </svg>
              <span className={`text-[10px] font-mono font-bold tabular-nums leading-none ${hpPct > 25 ? 'text-white' : 'text-rose-300'}`}>
                {combat.boatHp}/{combat.boatMaxHp}
              </span>
            </div>

            {/* Starboard Broadside (E) */}
            <div className="flex flex-col items-center gap-1 w-[58px]">
              <span className="text-[9px] font-mono font-bold text-white/80">E STBD</span>
              <div className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      p1.starboardReloadRemaining <= 0
                        ? 'bg-[#f4d498] border-amber-200 shadow-[0_0_6px_rgba(244,212,152,0.75)]'
                        : 'bg-white/15 border-white/25'
                    }`}
                  />
                ))}
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden relative">
                <div
                  className="absolute inset-y-0 bg-[#f4d498]/45"
                  style={{ left: `${goldStart * 100}%`, width: `${(goldEnd - goldStart) * 100}%` }}
                />
                <div
                  className={`h-full relative ${p1.starboardReloadRemaining <= 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  style={{ width: `${stbdPct}%` }}
                />
              </div>
              <span className="text-[9px] font-mono tabular-nums text-white/70">
                {p1.starboardReloadRemaining <= 0 ? 'READY' : `${p1.starboardReloadRemaining.toFixed(1)}s`}
              </span>
            </div>
          </div>

          {/* Bow Chaser (F / LMB) with gold perfect-reload zone + charge bar */}
          <div className="flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
            <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.1em]">
              <span className="inline-flex items-center gap-1 text-white/85">
                <Crosshair className="w-3 h-3 text-[#f4d498]" aria-hidden="true" />
                Bow Chaser (F)
              </span>
              <span className={`font-mono tabular-nums ${bowChargePct > 0 || bowInGoldWindow ? 'text-[#fde047]' : combat.ammo > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {bowChargePct > 0
                  ? `CHG ${bowChargePct}%`
                  : bowInGoldWindow
                    ? 'GOLD!'
                    : combat.ammo > 0
                      ? 'READY'
                      : `${combat.reloadRemainingSec.toFixed(1)}s`}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden relative">
              {combat.ammo <= 0 && !p1.bowPerfectAttempted && (
                <div
                  className="absolute inset-y-0 bg-[#fde047]/60"
                  style={{ left: `${goldStart * 100}%`, width: `${(goldEnd - goldStart) * 100}%` }}
                />
              )}
              <div
                className={`h-full relative transition-all duration-75 ${
                  bowChargePct > 0
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-200'
                    : combat.ammo > 0
                      ? 'bg-emerald-400'
                      : bowInGoldWindow
                        ? 'bg-[#fde047]'
                        : 'bg-amber-500'
                }`}
                style={{ width: `${bowChargePct > 0 ? bowChargePct : reloadPct}%` }}
              />
            </div>
          </div>

          {/* Repair (T) & Brace (Ctrl) badges */}
          <div className="flex items-center justify-between text-[10px] font-mono gap-2">
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${
                p1.repairHolding
                  ? 'bg-emerald-500/30 border-emerald-300 text-emerald-200'
                  : p1.repairCooldownRemaining > 0
                    ? 'bg-white/5 border-white/10 text-white/50'
                    : 'bg-white/10 border-white/20 text-emerald-300'
              }`}
            >
              <Wrench className="w-2.5 h-2.5" aria-hidden="true" />
              {p1.repairHolding
                ? `T ${Math.round(p1.repairHoldProgress * 100)}%`
                : p1.repairCooldownRemaining > 0
                  ? `T ${Math.ceil(p1.repairCooldownRemaining)}s`
                  : 'T FIX'}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${
                p1.bracing
                  ? 'bg-amber-400/30 border-amber-300 text-[#fde047]'
                  : 'bg-white/5 border-white/15 text-white/70'
              }`}
            >
              <Shield className="w-2.5 h-2.5" aria-hidden="true" />
              {p1.bracing ? 'BRACING' : 'CTRL'}
            </span>
            <span className="text-white/65 ml-auto">
              Ddg <strong className="text-emerald-300">{combat.dodgedCount}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Bottom-center Brass Arc: Speed · Drift Boost · Resolve (desktop lg+) */}
      {isPlayable && p1 && (
        <div
          data-testid="brass-arc"
          className="hidden lg:flex fixed left-1/2 -translate-x-1/2 bottom-2 z-20 flex-col items-center pointer-events-none"
        >
          <svg viewBox="0 0 220 76" className="w-[220px] h-[76px] drop-shadow-[0_6px_16px_rgba(0,0,0,0.55)]">
            {/* Brass frame backing */}
            <path
              d="M 18 68 A 96 60 0 0 1 202 68"
              fill="rgba(7,22,38,0.72)"
              stroke="rgba(244,212,152,0.42)"
              strokeWidth="1.8"
            />
            {/* Resolve track */}
            <path
              d="M 28 64 A 86 52 0 0 1 192 64"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Resolve fill arc */}
            <path
              d="M 28 64 A 86 52 0 0 1 192 64"
              fill="none"
              stroke={resolveVal >= 100 ? '#fde047' : resolveVal >= 25 ? '#38bdf8' : '#7dd3fc'}
              strokeWidth="7"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.round(resolveRatio * 100)} 100`}
            />
            {/* Drift charge / boost inner arc */}
            {(p1.driftCharge > 0.02 || p1.driftBoostActive) && (
              <path
                d="M 48 64 A 66 38 0 0 1 172 64"
                fill="none"
                stroke={p1.driftBoostActive ? '#34d399' : '#f59e0b'}
                strokeWidth="4"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${Math.round((p1.driftBoostActive ? 1 : p1.driftCharge) * 100)} 100`}
              />
            )}
            {/* Speed numeric */}
            <text
              x="110"
              y="48"
              textAnchor="middle"
              fill="#fbf7ef"
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '20px', fontWeight: 700 }}
            >
              {speedDisplay}
              <tspan fontSize="10" fill="rgba(255,255,255,0.72)"> KT</tspan>
            </text>
            <text
              x="110"
              y="63"
              textAnchor="middle"
              fill={resolveVal >= 100 ? '#fde047' : '#bae6fd'}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '9px', fontWeight: 700, letterSpacing: '0.12em' }}
            >
              {resolveVal >= 100 ? 'SPACE · SHATTERTIDE' : `RESOLVE ${resolveVal}/${resolveMax}`}
            </text>
          </svg>
        </div>
      )}

      {/* Bottom safe area: compact touch controls (coarse pointer or < 1024px) + combat hint */}
      <div className="flex flex-col items-center gap-1.5 pb-[max(12px,env(safe-area-inset-bottom))] px-[max(8px,env(safe-area-inset-left))]">
        {isPlayable && monsterActive && (
          <p className="hidden lg:block fixed bottom-[76px] left-1/2 -translate-x-1/2 text-[10px] text-white/90 tracking-wide hud-text-shadow px-2.5 py-0.5 rounded bg-[rgba(4,16,30,0.44)] whitespace-nowrap">
            F/Click Bow (Hold Charge · Gold Reload) · Q/E Broadsides · Shift+Turn Drift · Ctrl Brace · Hold T Fix · Space Bell
          </p>
        )}

        {/* Secondary mobile combat row (only when boss is active) */}
        {isPlayable && monsterActive && (
          <div className={`pointer-events-auto w-full justify-center items-center gap-1.5 ${isTouchDevice ? 'flex' : 'flex lg:hidden'}`}>
            <button
              type="button"
              aria-label="Fire port broadside"
              onPointerDown={(e) => {
                e.preventDefault();
                props.onFirePort();
              }}
              className={`min-w-[54px] px-2 h-11 rounded-md border text-[10px] font-bold tracking-wide shrink-0 ${
                p1 && p1.portReloadRemaining <= 0
                  ? 'bg-[#f4d498] text-[#0a2239] border-amber-200'
                  : 'bg-[rgba(7,22,38,0.82)] text-white/75 border-white/20'
              }`}
            >
              {p1 && p1.portReloadRemaining > 0 ? `Q ${p1.portReloadRemaining.toFixed(0)}s` : 'Q PORT'}
            </button>
            <button
              type="button"
              aria-label="Fire starboard broadside"
              onPointerDown={(e) => {
                e.preventDefault();
                props.onFireStarboard();
              }}
              className={`min-w-[54px] px-2 h-11 rounded-md border text-[10px] font-bold tracking-wide shrink-0 ${
                p1 && p1.starboardReloadRemaining <= 0
                  ? 'bg-[#f4d498] text-[#0a2239] border-amber-200'
                  : 'bg-[rgba(7,22,38,0.82)] text-white/75 border-white/20'
              }`}
            >
              {p1 && p1.starboardReloadRemaining > 0 ? `E ${p1.starboardReloadRemaining.toFixed(0)}s` : 'E STBD'}
            </button>
            <button
              type="button"
              aria-label="Brace hull"
              {...bindHold('brace')}
              className={`min-w-[54px] px-2 h-11 rounded-md border text-[10px] font-bold tracking-wide shrink-0 ${
                touchState.brace
                  ? 'bg-amber-400 text-[#1b1405] border-amber-200'
                  : 'bg-[rgba(7,22,38,0.82)] text-white/90 border-white/20'
              }`}
            >
              BRACE
            </button>
            <button
              type="button"
              aria-label="Hold to repair hull"
              onPointerDown={(e) => {
                e.preventDefault();
                setTouchRepairHeld(true);
                props.onSetTouchRepair(true);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setTouchRepairHeld(false);
                props.onSetTouchRepair(false);
              }}
              onPointerCancel={() => {
                setTouchRepairHeld(false);
                props.onSetTouchRepair(false);
              }}
              className={`min-w-[50px] px-2 h-11 rounded-md border text-[10px] font-bold tracking-wide shrink-0 ${
                touchRepairHeld || p1?.repairHolding
                  ? 'bg-emerald-500 text-[#052018] border-emerald-300'
                  : 'bg-[rgba(7,22,38,0.82)] text-emerald-300 border-white/20'
              }`}
            >
              {p1 && p1.repairCooldownRemaining > 0 ? `${Math.ceil(p1.repairCooldownRemaining)}s` : 'FIX'}
            </button>
          </div>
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
                aria-label={resolveVal >= 25 && monsterActive ? 'Ring Frost Bell' : 'Sound horn'}
                onPointerDown={(e) => {
                  e.preventDefault();
                  props.onHorn();
                }}
                className={`w-11 h-11 rounded-md border flex items-center justify-center shrink-0 ${
                  resolveVal >= 100 && monsterActive
                    ? 'bg-[#fde047] text-[#0a2239] border-yellow-200 shadow-[0_0_12px_rgba(253,224,71,0.85)]'
                    : resolveVal >= 25 && monsterActive
                      ? 'bg-sky-400/25 text-sky-200 border-sky-300/60'
                      : 'bg-[rgba(7,22,38,0.76)] text-[#f4d498] border-white/20'
                }`}
              >
                {resolveVal >= 25 && monsterActive ? (
                  <Bell className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Wind className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-1">
              {monsterActive && (
                <button
                  type="button"
                  aria-label="Fire cannon or attempt perfect reload"
                  disabled={!combat || combat.boatSunk}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    props.onFireShot();
                  }}
                  className={`min-w-[44px] px-2 h-11 rounded-md border text-[11px] font-bold tracking-wide transition-colors shrink-0 ${
                    bowInGoldWindow
                      ? 'bg-[#fde047] text-[#0a2239] border-yellow-100'
                      : combat && combat.ammo > 0
                        ? 'bg-emerald-500 text-[#052018] border-emerald-300'
                        : 'bg-[rgba(7,22,38,0.72)] text-amber-300 border-amber-400/35'
                  }`}
                >
                  {bowInGoldWindow
                    ? 'GOLD'
                    : combat && combat.ammo > 0
                      ? 'FIRE'
                      : `${combat?.reloadRemainingSec.toFixed(1) ?? 0}s`}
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
              Turn sharply or hold Ctrl to brace against meteors. Dodging builds Resolve; hold T to repair.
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
