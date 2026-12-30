import { useEffect, useRef } from 'react';
import { ATMOSPHERE_PRESETS } from '../game/atmosphere';
import { SeaAudioEngine } from '../game/audio';
import {
  computeHudSnapshot,
  createInitialBoatState,
  stepBoatPhysics,
} from '../game/boatPhysics';
import {
  buildCombatHudSnapshot,
  createInitialCombatState,
  firePlayerShot,
  getMonsterHitCenter,
  MONSTER_CONSTANTS,
  repairBoat as repairCombatBoat,
  resetCombatState,
  stepMonsterCombat,
  toggleMonsterSpawner,
  type CombatEvent,
} from '../game/monsterCombat';
import {
  SEA_PRESETS,
  type BoatInput,
  type CameraMode,
  type GamePhase,
  type HudSnapshot,
  type SeaState,
  type TimeOfDay,
  type WeatherMode,
} from '../game/types';
import { sampleWaveHeight } from '../game/waves';
import {
  createInitialWeatherState,
  setWeatherMode,
  stepWeatherState,
  WEATHER_PRESETS,
  windAngleToDegrees,
} from '../game/weather';
import type { SeaCanvasHandle } from './SeaCanvas';

interface OceanCanvas2DProps {
  phase: GamePhase;
  seaState: SeaState;
  timeOfDay: TimeOfDay;
  weatherMode: WeatherMode;
  cameraMode: CameraMode;
  muted: boolean;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onAimLockChange?: (locked: boolean) => void;
  onSceneReady?: () => void;
  onStartRequest: () => void;
  onTogglePause: () => void;
  onCycleCamera: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onToggleMute: () => void;
  onToggleDock: () => void;
  handleRef: React.MutableRefObject<SeaCanvasHandle | null>;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  spd: number;
  alpha: number;
}

interface SprayDot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbCss(rgb: [number, number, number], alpha = 1): string {
  return alpha >= 1
    ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
}

/**
 * Full-featured HTML5 2D Canvas ocean renderer used automatically when the
 * user's browser has WebGL disabled or sandboxed. Drives the exact same boat
 * buoyancy physics, dynamic weather state machine, Gerstner wave spectrum,
 * atmosphere presets, keyboard/touch controls, and procedural sea audio.
 */
export function OceanCanvas2D(props: OceanCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const phaseRef = useRef(props.phase);
  const seaStateRef = useRef(props.seaState);
  const timeOfDayRef = useRef(props.timeOfDay);
  const weatherModeRef = useRef(props.weatherMode);
  const cameraModeRef = useRef(props.cameraMode);
  const mutedRef = useRef(props.muted);

  const callbacksRef = useRef({
    onHudUpdate: props.onHudUpdate,
    onAimLockChange: props.onAimLockChange,
    onSceneReady: props.onSceneReady,
    onStartRequest: props.onStartRequest,
    onTogglePause: props.onTogglePause,
    onCycleCamera: props.onCycleCamera,
    onCycleTime: props.onCycleTime,
    onCycleWeather: props.onCycleWeather,
    onToggleMute: props.onToggleMute,
    onToggleDock: props.onToggleDock,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<BoatInput>({ throttle: 0, steer: 0, boost: false });

  useEffect(() => {
    phaseRef.current = props.phase;
    if (props.phase !== 'playing') {
      keysRef.current.clear();
      touchInputRef.current.throttle = 0;
      touchInputRef.current.steer = 0;
      touchInputRef.current.boost = false;
    }
  }, [props.phase]);

  useEffect(() => {
    seaStateRef.current = props.seaState;
  }, [props.seaState]);

  useEffect(() => {
    timeOfDayRef.current = props.timeOfDay;
  }, [props.timeOfDay]);

  useEffect(() => {
    weatherModeRef.current = props.weatherMode;
  }, [props.weatherMode]);

  useEffect(() => {
    cameraModeRef.current = props.cameraMode;
  }, [props.cameraMode]);

  useEffect(() => {
    mutedRef.current = props.muted;
  }, [props.muted]);

  useEffect(() => {
    callbacksRef.current = {
      onHudUpdate: props.onHudUpdate,
      onAimLockChange: props.onAimLockChange,
      onSceneReady: props.onSceneReady,
      onStartRequest: props.onStartRequest,
      onTogglePause: props.onTogglePause,
      onCycleCamera: props.onCycleCamera,
      onCycleTime: props.onCycleTime,
      onCycleWeather: props.onCycleWeather,
      onToggleMute: props.onToggleMute,
      onToggleDock: props.onToggleDock,
    };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const audio = new SeaAudioEngine();
    audio.setMuted(mutedRef.current);

    const boat = createInitialBoatState();
    const weather = createInitialWeatherState(weatherModeRef.current);
    const combat = createInitialCombatState();
    const liveInput: BoatInput = { throttle: 0, steer: 0, boost: false };
    let pointerScreenX = 0;
    let pointerScreenY = 0;
    let hasPointer = false;
    let lastMonsterScreenX = 0;
    let lastMonsterScreenY = 0;
    let lastMonsterScreenR = 54;
    let lastLocked2D = false;
    let lastBoatScreenX = 0;
    let lastBoatScreenY = 0;

    let simTime = 0;
    let hudAccum = 0;
    let curAmp = SEA_PRESETS[seaStateRef.current].amplitudeScale;
    let curSteep = SEA_PRESETS[seaStateRef.current].steepnessScale;
    let curWaveSpd = SEA_PRESETS[seaStateRef.current].speedScale;
    let curFoamBias = SEA_PRESETS[seaStateRef.current].foamBias;
    let scrollX = 0;

    // Seed deterministic stars
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const stars = Array.from({ length: 90 }, () => ({
      u: rand(),
      v: rand() * 0.44,
      r: 0.7 + rand() * 1.4,
      twinkle: rand() * Math.PI * 2,
    }));

    const clouds = Array.from({ length: 7 }, (_, i) => ({
      u: i / 7 + rand() * 0.08,
      v: 0.09 + rand() * 0.24,
      w: 0.14 + rand() * 0.12,
      h: 0.032 + rand() * 0.025,
      spd: 0.004 + rand() * 0.005,
    }));

    const raindrops: RainDrop[] = Array.from({ length: 180 }, () => ({
      x: rand(),
      y: rand(),
      len: 16 + rand() * 22,
      spd: 0.9 + rand() * 0.45,
      alpha: 0.22 + rand() * 0.34,
    }));

    const sprayPool: SprayDot[] = Array.from({ length: 70 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 1,
      age: 0,
      size: 2,
    }));
    let sprayCursor = 0;

    const emitSpray = (x: number, y: number, vx: number, vy: number, life: number, size: number) => {
      const p = sprayPool[sprayCursor];
      sprayCursor = (sprayCursor + 1) % sprayPool.length;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.age = 0;
      p.size = size;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const pushHudNow = () => {
      const snap = computeHudSnapshot(
        boat,
        liveInput.boost,
        weather.windSpeedKnots,
        windAngleToDegrees(weather.windAngleRad),
        WEATHER_PRESETS[weather.activePreset].label,
        weather.visibilityMeters,
      );
      snap.combat = buildCombatHudSnapshot(combat, boat);
      callbacksRef.current.onHudUpdate(snap);
    };

    const playCombatAudio = (events: CombatEvent[]) => {
      for (const ev of events) {
        if (ev.type === 'monster_spawn') audio.playMonsterSpawn();
        else if (ev.type === 'monster_despawn') audio.playMonsterDespawn();
        else if (ev.type === 'monster_windup') audio.playMonsterWindup();
        else if (ev.type === 'monster_throw') audio.playFishThrow();
        else if (ev.type === 'fish_near') audio.playFishNear();
        else if (ev.type === 'fish_splash') audio.playMeteorSplash();
        else if (ev.type === 'fish_dodged') audio.playDodgeChime();
        else if (ev.type === 'fish_hit_boat') audio.playBoatHit();
        else if (ev.type === 'cannon_fire') audio.playCannonFire();
        else if (ev.type === 'reload_complete') audio.playReloadReady();
        else if (ev.type === 'monster_hit') audio.playMonsterHit();
        else if (ev.type === 'shot_miss_splash') audio.playMeteorSplash();
        else if (ev.type === 'monster_killed') audio.playMonsterDeath();
        else if (ev.type === 'boat_sunk') audio.playBoatSunk();
      }
    };

    const triggerHorn = () => {
      audio.playHorn();
    };

    const resetBoat = () => {
      Object.assign(boat, createInitialBoatState());
      resetCombatState(combat, true);
      scrollX = 0;
      for (const p of sprayPool) p.active = false;
      pushHudNow();
    };

    const toggleMonster = () => {
      audio.unlock();
      if (phaseRef.current === 'title') {
        callbacksRef.current.onStartRequest();
      }
      toggleMonsterSpawner(combat, boat, simTime, curAmp, curWaveSpd);
      playCombatAudio(combat.events);
      combat.events.length = 0;
      pushHudNow();
    };

    const fireShot = () => {
      if (phaseRef.current !== 'playing') return;
      if (combat.phase !== 'active' && combat.phase !== 'spawning') return;
      audio.unlock();
      const hc = getMonsterHitCenter(combat);
      // Map screen pointer offset around monster silhouette in 2D fallback view
      const dxPx = hasPointer ? pointerScreenX - lastMonsterScreenX : 0;
      const dyPx = hasPointer ? pointerScreenY - lastMonsterScreenY : 0;
      const hitAimed = !hasPointer || Math.hypot(dxPx, dyPx) <= lastMonsterScreenR * 1.15;
      const targetX = hitAimed ? hc.x : hc.x + dxPx * 0.28;
      const targetY = hitAimed ? hc.y : Math.max(-2, hc.y - dyPx * 0.28);
      const targetZ = hc.z;
      const muzzleX = boat.x - Math.sin(boat.heading) * 2.2;
      const muzzleY = boat.y + 1.4;
      const muzzleZ = boat.z - Math.cos(boat.heading) * 2.2;
      if (firePlayerShot(combat, muzzleX, muzzleY, muzzleZ, targetX, targetY, targetZ)) {
        playCombatAudio(combat.events);
        combat.events.length = 0;
        for (let k = 0; k < 10; k++) {
          emitSpray(
            lastBoatScreenX + 52,
            lastBoatScreenY - 12,
            90 + Math.random() * 140,
            -50 - Math.random() * 90,
            0.35 + Math.random() * 0.25,
            3 + Math.random() * 3,
          );
        }
        pushHudNow();
      }
    };

    const repairBoat = () => {
      audio.unlock();
      repairCombatBoat(combat);
      pushHudNow();
    };

    props.handleRef.current = {
      triggerHorn,
      resetBoat,
      toggleMonster,
      fireShot,
      repairBoat,
      setTouchInput: (throttle: number, steer: number, boost: boolean) => {
        touchInputRef.current.throttle = throttle;
        touchInputRef.current.steer = steer;
        touchInputRef.current.boost = boost;
        audio.unlock();
      },
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const phase = phaseRef.current;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (phase === 'title') {
        if (code === 'Enter' || code === 'Space') {
          audio.unlock();
          callbacksRef.current.onStartRequest();
        }
        return;
      }

      if (!e.repeat) {
        if (code === 'Escape' || code === 'KeyP') {
          callbacksRef.current.onTogglePause();
          return;
        }
        if (code === 'KeyM') {
          callbacksRef.current.onToggleMute();
          return;
        }
        if (code === 'KeyH') {
          callbacksRef.current.onToggleDock();
          return;
        }
        if (code === 'KeyC' && phase === 'playing') {
          callbacksRef.current.onCycleCamera();
          return;
        }
        if (code === 'KeyV' && phase === 'playing') {
          callbacksRef.current.onCycleTime();
          return;
        }
        if (code === 'KeyG' && phase === 'playing') {
          callbacksRef.current.onCycleWeather();
          return;
        }
        if (code === 'Space' && phase === 'playing') {
          triggerHorn();
          return;
        }
        if (code === 'KeyR' && phase === 'playing') {
          resetBoat();
          return;
        }
        if (code === 'KeyF' && phase === 'playing') {
          fireShot();
          return;
        }
      }

      keysRef.current.add(code);
      if (phase === 'playing') audio.unlock();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const clearInputs = () => {
      keysRef.current.clear();
      touchInputRef.current.throttle = 0;
      touchInputRef.current.steer = 0;
      touchInputRef.current.boost = false;
    };

    const onPointerMove2D = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerScreenX = e.clientX - rect.left;
      pointerScreenY = e.clientY - rect.top;
      hasPointer = true;
    };
    const onPointerDown2D = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      onPointerMove2D(e);
      if (
        phaseRef.current === 'playing' &&
        (combat.phase === 'active' || combat.phase === 'spawning')
      ) {
        fireShot();
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
    canvas.addEventListener('pointermove', onPointerMove2D);
    canvas.addEventListener('pointerdown', onPointerDown2D);

    const stormSkyRgb = hexToRgb('#1c2633');
    const fogMistRgb = hexToRgb('#9eaeb9');
    const stormWaterRgb = hexToRgb('#0c1b28');

    let rafId = 0;
    let disposed = false;
    let lastNow = performance.now();

    const drawBoat = (
      cx: number,
      cy: number,
      scale: number,
      roll: number,
      pitch: number,
      lightGlow: number,
      isHelm: boolean,
    ) => {
      ctx.save();
      ctx.translate(cx, cy);

      if (isHelm) {
        // First-person bow & mahogany helm silhouette
        const bobY = pitch * 42;
        ctx.translate(0, bobY);
        ctx.rotate(roll * 0.55);

        // Bow deck triangle
        ctx.beginPath();
        ctx.moveTo(-210 * scale, 180 * scale);
        ctx.lineTo(-92 * scale, -18 * scale);
        ctx.lineTo(0, -48 * scale);
        ctx.lineTo(92 * scale, -18 * scale);
        ctx.lineTo(210 * scale, 180 * scale);
        ctx.closePath();
        ctx.fillStyle = '#a87240';
        ctx.fill();
        ctx.strokeStyle = '#5c2e16';
        ctx.lineWidth = 4 * scale;
        ctx.stroke();

        // Center mahogany inlay
        ctx.fillStyle = '#5c2e16';
        ctx.fillRect(-10 * scale, -44 * scale, 20 * scale, 224 * scale);

        // Windshield arc
        ctx.beginPath();
        ctx.moveTo(-195 * scale, 52 * scale);
        ctx.quadraticCurveTo(0, -90 * scale, 195 * scale, 52 * scale);
        ctx.strokeStyle = 'rgba(220,232,240,0.85)';
        ctx.lineWidth = 5 * scale;
        ctx.stroke();
        ctx.fillStyle = 'rgba(22,56,77,0.22)';
        ctx.fill();

        // Mahogany helm wheel at bottom right
        ctx.save();
        ctx.translate(65 * scale, 125 * scale);
        ctx.rotate(boat.rudderAngle * 3.1);
        ctx.beginPath();
        ctx.arc(0, 0, 48 * scale, 0, Math.PI * 2);
        ctx.strokeStyle = '#5c2e16';
        ctx.lineWidth = 9 * scale;
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * -46 * scale, Math.sin(a) * -46 * scale);
          ctx.lineTo(Math.cos(a) * 46 * scale, Math.sin(a) * 46 * scale);
          ctx.strokeStyle = '#d4a44d';
          ctx.lineWidth = 4 * scale;
          ctx.stroke();
        }
        ctx.restore();

        ctx.restore();
        return;
      }

      // 3rd-person side-three-quarter classic wooden coastal launch
      ctx.rotate(roll * 0.45 + pitch * 0.35);
      ctx.scale(scale, scale);

      // Underwater shadow
      ctx.beginPath();
      ctx.ellipse(0, 14, 78, 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(2, 12, 24, 0.32)';
      ctx.fill();

      // Anchor mast + warm glowing lantern
      ctx.strokeStyle = '#dce3e8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-44, -22);
      ctx.lineTo(-44, -64);
      ctx.stroke();
      if (lightGlow > 0.15) {
        const lg = ctx.createRadialGradient(-44, -66, 2, -44, -66, 26 + lightGlow * 18);
        lg.addColorStop(0, `rgba(255, 224, 150, ${Math.min(0.95, 0.4 + lightGlow * 0.5)})`);
        lg.addColorStop(1, 'rgba(255, 200, 110, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(-44, -66, 26 + lightGlow * 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffeed0';
      ctx.beginPath();
      ctx.arc(-44, -66, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Hull ivory body
      ctx.beginPath();
      ctx.moveTo(-66, -18);
      ctx.lineTo(54, -22);
      ctx.quadraticCurveTo(84, -25, 92, -32);
      ctx.quadraticCurveTo(80, -2, 58, 10);
      ctx.lineTo(-58, 12);
      ctx.lineTo(-68, -4);
      ctx.closePath();
      ctx.fillStyle = '#f4f0e6';
      ctx.fill();

      // Navy waterline stripe
      ctx.beginPath();
      ctx.moveTo(-66, -2);
      ctx.lineTo(66, -5);
      ctx.lineTo(62, 1);
      ctx.lineTo(-64, 4);
      ctx.closePath();
      ctx.fillStyle = '#16324f';
      ctx.fill();

      // Mahogany gunwale coaming
      ctx.beginPath();
      ctx.moveTo(-68, -18);
      ctx.lineTo(56, -22);
      ctx.lineTo(92, -32);
      ctx.lineTo(86, -26);
      ctx.lineTo(54, -15);
      ctx.lineTo(-68, -11);
      ctx.closePath();
      ctx.fillStyle = '#5c2e16';
      ctx.fill();

      // Teak foredeck strip
      ctx.beginPath();
      ctx.moveTo(22, -23);
      ctx.lineTo(84, -30);
      ctx.lineTo(54, -20);
      ctx.closePath();
      ctx.fillStyle = '#b47c47';
      ctx.fill();

      // Curved glass windshield with chrome frame
      ctx.beginPath();
      ctx.moveTo(8, -22);
      ctx.lineTo(22, -42);
      ctx.lineTo(44, -36);
      ctx.lineTo(36, -22);
      ctx.closePath();
      ctx.fillStyle = 'rgba(22, 56, 77, 0.48)';
      ctx.fill();
      ctx.strokeStyle = '#dce3e8';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Seats (navy marine canvas)
      ctx.fillStyle = '#1c3a57';
      ctx.fillRect(-52, -32, 16, 16);
      ctx.fillRect(-16, -34, 14, 16);

      // Outboard motor
      ctx.fillStyle = '#1a2634';
      ctx.fillRect(-78, -32, 16, 26);
      ctx.fillStyle = '#f4f0e6';
      ctx.fillRect(-77, -36, 14, 6);
      ctx.fillStyle = '#d4a44d';
      ctx.fillRect(-78, -22, 16, 3);
      ctx.fillRect(-72, -6, 6, 20);

      // Starboard green nav light
      ctx.fillStyle = '#1ee378';
      ctx.beginPath();
      ctx.arc(38, -20, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastNow) / 1000, 0.001), 0.05);
      lastNow = now;

      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const phase = phaseRef.current;
      const isPaused = phase === 'paused';
      const atmo = ATMOSPHERE_PRESETS[timeOfDayRef.current];
      const seaPreset = SEA_PRESETS[seaStateRef.current];

      if (weather.mode !== weatherModeRef.current) {
        setWeatherMode(weather, weatherModeRef.current);
      }
      const weatherEffects = stepWeatherState(weather, isPaused ? 0 : dt);
      if (weather.thunderPending > 0 && !isPaused) {
        audio.playThunder(weather.thunderPending);
      }
      audio.setMuted(mutedRef.current);

      const damp = 1 - Math.exp(-2.0 * dt);
      curAmp += (seaPreset.amplitudeScale * weather.waveAmpBonus - curAmp) * damp;
      curSteep += (seaPreset.steepnessScale * weather.waveSteepBonus - curSteep) * damp;
      curWaveSpd += (seaPreset.speedScale * weather.waveSpeedBonus - curWaveSpd) * damp;
      curFoamBias +=
        (Math.max(0.22, seaPreset.foamBias + weather.foamBiasOffset) - curFoamBias) * damp;

      const activeSeaPreset = {
        ...seaPreset,
        amplitudeScale: curAmp,
        steepnessScale: curSteep,
        speedScale: curWaveSpd,
        foamBias: curFoamBias,
      };

      if (!isPaused) {
        simTime += dt;
        if (phase === 'playing') {
          const keys = keysRef.current;
          const kbThrottle =
            (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
          const kbSteer =
            (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
            (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
          const kbBoost = keys.has('ShiftLeft') || keys.has('ShiftRight');

          liveInput.throttle = Math.max(-1, Math.min(1, kbThrottle + touchInputRef.current.throttle));
          liveInput.steer = Math.max(-1, Math.min(1, kbSteer + touchInputRef.current.steer));
          liveInput.boost = kbBoost || touchInputRef.current.boost;
        } else {
          liveInput.throttle = 0;
          liveInput.steer = 0;
          liveInput.boost = false;
        }

        stepBoatPhysics(boat, liveInput, simTime, dt, activeSeaPreset, weatherEffects);
        scrollX += boat.speed * dt * 16;

        const cEvents = stepMonsterCombat(combat, boat, simTime, dt, curAmp, curWaveSpd);
        if (cEvents.length > 0) {
          playCombatAudio(cEvents);
          for (const ev of cEvents) {
            if (ev.type === 'fish_splash' || ev.type === 'fish_hit_boat' || ev.type === 'monster_killed') {
              for (let k = 0; k < 14; k++) {
                emitSpray(
                  lastBoatScreenX + (ev.type === 'monster_killed' ? 280 : 0) + (Math.random() - 0.5) * 40,
                  lastBoatScreenY,
                  (Math.random() - 0.5) * 160,
                  -80 - Math.random() * 140,
                  0.6 + Math.random() * 0.4,
                  3 + Math.random() * 4,
                );
              }
            }
          }
          hudAccum = 0.2;
        }

        audio.update(
          simTime,
          boat.speed,
          boat.throttleActual,
          curAmp,
          boat.waveImpact,
          false,
          weatherEffects.rainIntensity,
          weatherEffects.windSpeedKnots,
        );
      } else {
        audio.update(
          simTime,
          0,
          0,
          curAmp,
          0,
          true,
          weatherEffects.rainIntensity,
          weatherEffects.windSpeedKnots,
        );
      }

      // Compute sky, horizon, and water colors blended with weather
      const stormMix = Math.min(1, weather.skyDarken * 1.25);
      const fogMix = Math.min(1, weather.fogBlend * 0.82 * (1 - weather.rainIntensity * 0.55));
      const flash = weather.lightningFlash;

      let skyTop = mixRgb(
        mixRgb(hexToRgb(atmo.skyTopColor), fogMistRgb, fogMix * 0.85),
        stormSkyRgb,
        stormMix * 0.92,
      );
      let skyMid = mixRgb(
        mixRgb(hexToRgb(atmo.skyMidColor), fogMistRgb, fogMix * 0.9),
        stormSkyRgb,
        stormMix * 0.86,
      );
      let horizon = mixRgb(
        mixRgb(hexToRgb(atmo.fogColor), fogMistRgb, fogMix),
        stormSkyRgb,
        stormMix * 0.82,
      );
      if (flash > 0.04) {
        const flashRgb: [number, number, number] = [200, 222, 245];
        skyTop = mixRgb(skyTop, flashRgb, flash * 0.42);
        skyMid = mixRgb(skyMid, flashRgb, flash * 0.36);
        horizon = mixRgb(horizon, flashRgb, flash * 0.3);
      }

      const deepWater = mixRgb(hexToRgb(atmo.waterDeepColor), stormWaterRgb, stormMix * 0.72);
      const shallowWater = mixRgb(hexToRgb(atmo.waterShallowColor), stormWaterRgb, stormMix * 0.62);
      const foamRgb = hexToRgb(atmo.waterFoamColor);

      const horizonY = h * (cameraModeRef.current === 'high' ? 0.32 : 0.46);

      // 1. Sky dome gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
      skyGrad.addColorStop(0, rgbCss(skyTop));
      skyGrad.addColorStop(0.55, rgbCss(skyMid));
      skyGrad.addColorStop(1, rgbCss(horizon));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY + 14);

      // Stars at sunset / night when not obscured by clouds
      const starOp = atmo.starOpacity * (1 - weather.cloudOpacity * 0.85);
      if (starOp > 0.02) {
        for (const s of stars) {
          const twinkle = 0.65 + 0.35 * Math.sin(simTime * 2.2 + s.twinkle);
          ctx.fillStyle = `rgba(235, 245, 255, ${(starOp * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.u * w, s.v * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sun / moon disc (attenuated during storms & dense fog)
      const sunHide = Math.max(0.06, 1 - stormMix * 0.92 - fogMix * 0.72);
      const sunX = w * 0.34;
      const sunY = horizonY - h * Math.max(0.05, (atmo.sunElevationDeg / 90) * 0.42);
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, h * 0.28);
      sunGlow.addColorStop(0, rgbCss(hexToRgb(atmo.sunDiscColor), 0.9 * sunHide));
      sunGlow.addColorStop(0.18, rgbCss(hexToRgb(atmo.sunGlowColor), 0.42 * sunHide));
      sunGlow.addColorStop(1, rgbCss(hexToRgb(atmo.sunGlowColor), 0));
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, h * 0.28, 0, Math.PI * 2);
      ctx.fill();

      // Drifting cloud bands (soft overlapping puffs)
      if (weather.cloudOpacity > 0.05) {
        const cloudColor = mixRgb(horizon, [245, 248, 252], 0.24 * (1 - stormMix * 0.68));
        for (const c of clouds) {
          const cx = ((c.u + simTime * c.spd * (0.6 + weatherEffects.windSpeedKnots / 22)) % 1.3 - 0.15) * w;
          const cy = c.v * h;
          const radX = c.w * w * 0.55;
          const radY = c.h * h * 1.15;
          const cg = ctx.createRadialGradient(cx, cy, radY * 0.2, cx, cy, radX);
          cg.addColorStop(0, rgbCss(cloudColor, weather.cloudOpacity * 0.42));
          cg.addColorStop(0.55, rgbCss(cloudColor, weather.cloudOpacity * 0.22));
          cg.addColorStop(1, rgbCss(cloudColor, 0));
          ctx.fillStyle = cg;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, radY / radX);
          ctx.beginPath();
          ctx.arc(0, 0, radX, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Ocean base gradient
      const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      waterGrad.addColorStop(0, rgbCss(horizon));
      waterGrad.addColorStop(0.18, rgbCss(shallowWater));
      waterGrad.addColorStop(1, rgbCss(deepWater));
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Sun shimmer column on water
      if (sunHide > 0.15) {
        for (let i = 0; i < 16; i++) {
          const t = i / 16;
          const ry = horizonY + 8 + t * t * (h - horizonY - 12);
          const rw = (36 + t * 180) * (0.75 + 0.25 * Math.sin(simTime * 2.4 + i * 1.7));
          const rx = sunX + Math.sin(simTime * 1.3 + i * 0.9) * (10 + t * 24);
          ctx.fillStyle = rgbCss(hexToRgb(atmo.sunDiscColor), (0.34 - t * 0.22) * sunHide);
          ctx.fillRect(rx - rw * 0.5, ry, rw, 2.2 + t * 3.5);
        }
      }

      // 3. Layered Gerstner rolling wave ribbons
      const layers = 8;
      const boatLayerIndex = 5;
      const boatX = w * (cameraModeRef.current === 'helm' ? 0.5 : 0.48);
      const boatScale =
        cameraModeRef.current === 'high'
          ? 0.72
          : cameraModeRef.current === 'wake'
            ? 1.25
            : cameraModeRef.current === 'helm'
              ? 1.0
              : w < 600
                ? 0.85
                : 1.08;
      const lightGlow = atmo.boatLightIntensity + weather.boatLightBoost;
      const step = Math.max(24, w / 32);

      for (let i = 0; i < layers; i++) {
        const depth = (i + 1) / layers; // 0.125 distant -> 1.0 foreground
        const baseY = horizonY + Math.pow(depth, 1.58) * (h - horizonY) * 0.94;
        const ampPx = (4 + depth * 22) * curAmp;
        const layerCol = mixRgb(
          horizon,
          mixRgb(shallowWater, deepWater, depth * 0.85),
          0.35 + depth * 0.65,
        );

        const wavePtsX: number[] = [];
        const wavePtsY: number[] = [];
        for (let x = 0; x <= w + step; x += step) {
          const wx = (x + scrollX * (0.18 + depth * 0.85)) * (0.045 / (0.3 + depth * 0.7));
          const wz = i * 11.5;
          const wy =
            baseY + sampleWaveHeight(wx, wz, simTime, curAmp * (0.35 + depth * 0.75), curWaveSpd) * ampPx * 0.42;
          wavePtsX.push(x);
          wavePtsY.push(wy);
        }

        const traceWaveCurve = () => {
          ctx.moveTo(wavePtsX[0], wavePtsY[0]);
          for (let j = 1; j < wavePtsX.length - 1; j++) {
            const mx = (wavePtsX[j] + wavePtsX[j + 1]) * 0.5;
            const my = (wavePtsY[j] + wavePtsY[j + 1]) * 0.5;
            ctx.quadraticCurveTo(wavePtsX[j], wavePtsY[j], mx, my);
          }
          const last = wavePtsX.length - 1;
          ctx.lineTo(wavePtsX[last], wavePtsY[last]);
        };

        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(wavePtsX[0], wavePtsY[0]);
        for (let j = 1; j < wavePtsX.length - 1; j++) {
          const mx = (wavePtsX[j] + wavePtsX[j + 1]) * 0.5;
          const my = (wavePtsY[j] + wavePtsY[j + 1]) * 0.5;
          ctx.quadraticCurveTo(wavePtsX[j], wavePtsY[j], mx, my);
        }
        ctx.lineTo(wavePtsX[wavePtsX.length - 1], wavePtsY[wavePtsY.length - 1]);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = rgbCss(layerCol);
        ctx.fill();

        // Crisp subtle crest foam line reusing smoothed wave curve
        if (depth > 0.25) {
          const crestAlpha = Math.max(0.06, Math.min(0.46, (0.68 - curFoamBias) * 0.65 + depth * 0.12));
          ctx.strokeStyle = rgbCss(foamRgb, crestAlpha * (1 - fogMix * 0.45));
          ctx.lineWidth = 1.0 + depth * 1.25;
          ctx.beginPath();
          traceWaveCurve();
          ctx.stroke();
        }

        // Draw boat & wake nestled between mid-foreground wave layers
        if (i === boatLayerIndex) {
          const boatWaveY =
            baseY +
            sampleWaveHeight(
              (boatX + scrollX * (0.18 + depth * 0.85)) * (0.045 / (0.3 + depth * 0.7)),
              i * 11.5,
              simTime,
              curAmp * (0.35 + depth * 0.75),
              curWaveSpd,
            ) *
              ampPx *
              0.42 -
            2;

          // Wake ribbon behind boat when moving
          const absSpd = Math.abs(boat.speed);
          if (absSpd > 0.5 && cameraModeRef.current !== 'helm') {
            const wakeLen = Math.min(260, absSpd * 18) * boatScale;
            ctx.strokeStyle = rgbCss(foamRgb, Math.min(0.65, absSpd / 14));
            ctx.lineWidth = 3 * boatScale;
            ctx.beginPath();
            ctx.moveTo(boatX - 64 * boatScale, boatWaveY + 4);
            ctx.quadraticCurveTo(
              boatX - 64 * boatScale - wakeLen * 0.5,
              boatWaveY + 10 + Math.sin(simTime * 5) * 3,
              boatX - 64 * boatScale - wakeLen,
              boatWaveY + 22,
            );
            ctx.stroke();
          }

          // Emit bow spray droplets when moving
          if (!isPaused && absSpd > 2.2 && Math.random() < Math.min(0.75, absSpd / 18)) {
            emitSpray(
              boatX + 68 * boatScale,
              boatWaveY + 2,
              -28 - absSpd * 4 + (Math.random() - 0.5) * 20,
              -36 - absSpd * 3 - Math.random() * 28,
              0.45 + Math.random() * 0.3,
              1.8 + Math.random() * 2.2,
            );
          }

          const renderedBoatY = cameraModeRef.current === 'helm' ? h * 0.72 : boatWaveY;
          lastBoatScreenX = boatX;
          lastBoatScreenY = renderedBoatY;

          drawBoat(
            boatX,
            renderedBoatY,
            boatScale,
            boat.roll,
            boat.pitch,
            lightGlow,
            cameraModeRef.current === 'helm',
          );

          // Bow cannon silhouette when combat is active
          if (combat.phase !== 'inactive' && cameraModeRef.current !== 'helm') {
            ctx.save();
            ctx.translate(boatX + 34 * boatScale, renderedBoatY - 22 * boatScale);
            ctx.fillStyle = combat.ammo > 0 ? '#10b981' : '#ef4444';
            ctx.beginPath();
            ctx.arc(0, 2, 5 * boatScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.rotate(-0.18);
            ctx.fillStyle = '#24303c';
            ctx.fillRect(0 - combat.cannonRecoil * 8, -4 * boatScale, 26 * boatScale, 7 * boatScale);
            ctx.restore();
          }
        }
      }

      // 3b. 2D fallback Sea Monster, flying fish arcs, landing telegraph & cannon shots
      if (combat.phase !== 'inactive') {
        const monsterScreenX = Math.min(w - 130, lastBoatScreenX + Math.min(w * 0.36, 360));
        const emergeY = (1 - combat.emergeFactor) * 140;
        const monsterScreenY = horizonY + 95 + emergeY + Math.sin(simTime * 2.2) * 8;
        const mScale = Math.max(0.75, Math.min(1.15, w / 1280));
        lastMonsterScreenX = monsterScreenX;
        lastMonsterScreenY = monsterScreenY - 46 * mScale;
        lastMonsterScreenR = 58 * mScale;

        const isWinding = combat.windupTimer > 0 && combat.phase === 'active';
        const lockedNow =
          hasPointer &&
          (combat.phase === 'active' || combat.phase === 'spawning') &&
          Math.hypot(pointerScreenX - lastMonsterScreenX, pointerScreenY - lastMonsterScreenY) <= lastMonsterScreenR * 1.15;
        if (lockedNow !== lastLocked2D) {
          lastLocked2D = lockedNow;
          callbacksRef.current.onAimLockChange?.(lockedNow);
        }

        ctx.save();
        ctx.translate(monsterScreenX, monsterScreenY);
        ctx.rotate(combat.deathRoll * 0.65);
        ctx.scale(mScale, mScale);
        // Back coil
        ctx.fillStyle = combat.hitFlashTimer > 0 ? '#ffd166' : '#0f4c52';
        ctx.beginPath();
        ctx.arc(82, 18, 42, Math.PI, 0);
        ctx.fill();
        // Neck & torso
        ctx.beginPath();
        ctx.moveTo(-42, 40);
        ctx.quadraticCurveTo(-55, -75, -10, -108);
        ctx.quadraticCurveTo(38, -112, 48, -68);
        ctx.lineTo(52, 40);
        ctx.closePath();
        ctx.fill();
        // Glowing eye
        ctx.fillStyle = isWinding ? '#ff3b30' : '#ffd166';
        ctx.beginPath();
        ctx.arc(-18, -76, isWinding ? 9 : 7, 0, Math.PI * 2);
        ctx.fill();
        // Snapping jaw
        ctx.fillStyle = '#3b8ea5';
        ctx.beginPath();
        ctx.moveTo(-58, -56);
        ctx.lineTo(-10, -64);
        ctx.lineTo(-12, -48 + (isWinding ? 14 : 0));
        ctx.closePath();
        ctx.fill();
        // Lock ring
        if (lockedNow) {
          ctx.strokeStyle = combat.ammo > 0 ? '#fde047' : '#94a3b8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, -46, 62, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Active fish projectiles & water telegraph ring
        const rightX = Math.cos(boat.heading);
        const rightZ = -Math.sin(boat.heading);
        for (const f of combat.fishes) {
          if (!f.active) continue;
          const u = Math.min(1, f.elapsed / Math.max(0.01, f.flightTime));
          const relTargetX = (f.targetX - boat.x) * rightX + (f.targetZ - boat.z) * rightZ;
          const landX = lastBoatScreenX + Math.max(-180, Math.min(180, relTargetX * 14));
          const landY = lastBoatScreenY + 12;

          // Telegraph ring
          ctx.strokeStyle = f.flightTime - f.elapsed < 0.9 ? 'rgba(255,77,79,0.9)' : 'rgba(251,191,36,0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(landX, landY, 34 * (1 - u * 0.4), 10 * (1 - u * 0.4), 0, 0, Math.PI * 2);
          ctx.stroke();

          // Flying jagged Ice Meteor along arc from monster mouth
          const fx = monsterScreenX + (landX - monsterScreenX) * u;
          const fy = lastMonsterScreenY + (landY - lastMonsterScreenY) * u - 4 * 120 * u * (1 - u);
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(f.spinAngle);
          ctx.fillStyle = 'rgba(56,189,248,0.45)';
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#bae6fd';
          ctx.beginPath();
          ctx.moveTo(0, -16);
          ctx.lineTo(14, -4);
          ctx.lineTo(10, 14);
          ctx.lineTo(-12, 12);
          ctx.lineTo(-15, -6);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Player cannon tracer shots
        for (const s of combat.shots) {
          if (!s.active) continue;
          const p = Math.min(1, s.distTraveled / Math.max(1, MONSTER_CONSTANTS.preferredRange));
          const sx = lastBoatScreenX + 52 + (lastMonsterScreenX - (lastBoatScreenX + 52)) * p;
          const sy = lastBoatScreenY - 18 + (lastMonsterScreenY - (lastBoatScreenY - 18)) * p;
          ctx.fillStyle = '#fff7cc';
          ctx.beginPath();
          ctx.arc(sx, sy, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (lastLocked2D) {
        lastLocked2D = false;
        callbacksRef.current.onAimLockChange?.(false);
      }

      // 4. Update & draw bow spray particles
      for (const p of sprayPool) {
        if (!p.active) continue;
        if (!isPaused) {
          p.age += dt;
          if (p.age >= p.life) {
            p.active = false;
            continue;
          }
          p.vy += 120 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        const alpha = Math.sin((p.age / p.life) * Math.PI) * 0.72;
        ctx.fillStyle = rgbCss(foamRgb, alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Dense maritime fog overlay when visibility drops
      if (weather.fogBlend > 0.04) {
        const fogOverlayAlpha = Math.min(0.62, weather.fogBlend * (1 - weather.rainIntensity * 0.42) * 0.62);
        const fg = ctx.createLinearGradient(0, 0, 0, h);
        fg.addColorStop(0, rgbCss(horizon, fogOverlayAlpha * 0.65));
        fg.addColorStop(0.5, rgbCss(horizon, fogOverlayAlpha));
        fg.addColorStop(1, rgbCss(horizon, fogOverlayAlpha * 0.38));
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);
      }

      // 6. Diagonal wind-slanted rain streaks during rainstorms
      if (weatherEffects.rainIntensity > 0.03) {
        const slant = Math.max(-18, Math.min(18, weatherEffects.windDirX * weatherEffects.windSpeedKnots * 0.42));
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = `rgba(218, 234, 248, ${(weatherEffects.rainIntensity * 0.5).toFixed(3)})`;
        ctx.beginPath();
        const activeCount = Math.round(raindrops.length * weatherEffects.rainIntensity);
        for (let i = 0; i < activeCount; i++) {
          const r = raindrops[i];
          if (!isPaused) {
            r.y += r.spd * (0.9 + weatherEffects.rainIntensity * 0.7) * dt;
            r.x += (slant / w) * 32 * dt;
            if (r.y > 1.05) {
              r.y = -0.05;
              r.x = Math.random();
            }
            if (r.x > 1.05) r.x -= 1.1;
            else if (r.x < -0.05) r.x += 1.1;
          }
          const rx = r.x * w;
          const ry = r.y * h;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - slant * 0.85, ry + r.len);
        }
        ctx.stroke();
      }

      // Throttled HUD updates
      hudAccum += dt;
      if (hudAccum >= 0.1 && phase === 'playing') {
        hudAccum = 0;
        const snap = computeHudSnapshot(
          boat,
          liveInput.boost,
          weatherEffects.windSpeedKnots,
          windAngleToDegrees(weatherEffects.windAngleRad),
          WEATHER_PRESETS[weather.activePreset].label,
          weather.visibilityMeters,
        );
        snap.combat = buildCombatHudSnapshot(combat, boat);
        callbacksRef.current.onHudUpdate(snap);
      }

      const elapsedMs = performance.now() - now;
      if (elapsedMs > 18) {
        rafId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 32);
      } else {
        rafId = requestAnimationFrame(tick);
    callbacksRef.current.onSceneReady?.();
      }
    };

    rafId = requestAnimationFrame(tick);
    callbacksRef.current.onSceneReady?.();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      canvas.removeEventListener('pointermove', onPointerMove2D);
      canvas.removeEventListener('pointerdown', onPointerDown2D);
      props.handleRef.current = null;
      audio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      aria-label="Endless ocean viewport"
      data-testid="ocean-canvas"
      className="fixed inset-0 block w-full h-full overflow-hidden"
    />
  );
}
