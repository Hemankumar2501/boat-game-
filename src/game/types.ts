export type { GameState } from './core/stateMachine';
export type GamePhase = 'title' | 'playing' | 'paused';

export type SeaState = 'calm' | 'swell' | 'choppy';

export type TimeOfDay = 'morning' | 'noon' | 'sunset' | 'night';

export type CameraMode = 'chase' | 'helm' | 'wake' | 'high';

export type WeatherMode = 'auto' | 'clear' | 'breezy' | 'fog' | 'storm';

export interface WeatherEffects {
  windDirX: number; // unit vector X (direction wind blows toward)
  windDirZ: number; // unit vector Z
  windSpeedKnots: number;
  windAngleRad: number;
  driftFactor: number;
  turnTurbulence: number;
  rainIntensity: number;
  visibilityMeters: number;
  gustPhase: number;
}

export interface BoatInput {
  throttle: number; // -1 (reverse) .. 0 .. +1 (full ahead)
  steer: number; // -1 (left/port) .. 0 .. +1 (right/starboard)
  boost: boolean;
  brace?: boolean; // Ctrl: cut incoming damage by 60%, slower speed
}

export interface BoatState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians; 0 = facing -Z (North), positive = turning left (CCW in Three.js Y-up)
  speed: number; // m/s forward velocity (negative = astern)
  yawRate: number; // rad/s
  throttleActual: number; // smoothed throttle -1..1
  rudderAngle: number; // radians -0.5..0.5
  pitch: number; // radians (positive = bow up)
  roll: number; // radians (positive = roll left/port)
  heaveVel: number;
  pitchVel: number;
  rollVel: number;
  propAngle: number;
  distanceMeters: number;
  waveImpact: number; // 0..1 spray trigger impulse
  // Phase 1 sailing feel: drifting, mini-boost & bracing
  drifting: boolean;
  driftCharge: number; // 0..1 accumulated while sliding
  driftBoostTimer: number; // >0 mini-boost active after drift release
  driftDir: number; // -1 port slide / +1 starboard slide
  bracing: boolean;
}

export type MonsterPhase = 'inactive' | 'spawning' | 'active' | 'despawning' | 'dead';

export type FishAttackPattern = 'direct' | 'lead' | 'flank_cross' | 'skim_fast';

export interface CombatHudSnapshot {
  monsterPhase: MonsterPhase;
  monsterHp: number;
  monsterMaxHp: number;
  monsterDistanceMeters: number;
  boatHp: number;
  boatMaxHp: number;
  boatSunk: boolean;
  ammo: number;
  reloadRemainingSec: number;
  reloadDurationSec: number;
  throwCooldownSec: number;
  isWindingUp: boolean;
  attackPatternLabel: string;
  incomingFishCount: number;
  nearestFishEtaSec: number | null;
  regenActive: boolean;
  dodgedCount: number;
  hitsTakenCount: number;
  killsCount: number;
  calloutText: string;
  calloutTone: 'neutral' | 'good' | 'danger' | 'warn';
  calloutAlpha: number;
  hitVignetteAlpha: number;
  phase1?: import('./combat/combatEngine').Phase1CombatHud;
}

export interface WorldHudSnapshot {
  compassMarkers: import('./world/shiverglassReach').CompassMarker[];
  nearbyPortId: string | null;
  nearbyPortName: string | null;
  activeEventLabel: string | null;
  activeEventHint: string | null;
  activeEventDistance: number | null;
  activeEventPos: { x: number; z: number; label: string } | null;
  playerX: number;
  playerZ: number;
  rewardBanner: string;
  rewardBannerAlpha: number;
  regionId?: import('./world/regions').RegionId;
  regionName?: string;
  regionTwistActive?: string | null;
}

export interface HudSnapshot {
  speedKnots: number;
  headingDeg: number;
  cardinal: string;
  distanceNm: number;
  throttlePct: number;
  boostActive: boolean;
  windKnots: number;
  windDeg: number;
  weatherLabel: string;
  visibilityMeters: number;
  isFogOrStorm: boolean;
  combat?: CombatHudSnapshot;
  world?: WorldHudSnapshot;
}

export interface SeaPreset {
  id: SeaState;
  label: string;
  amplitudeScale: number;
  steepnessScale: number;
  speedScale: number;
  foamBias: number;
  sprayMultiplier: number;
}

export const SEA_PRESETS: Record<SeaState, SeaPreset> = {
  calm: {
    id: 'calm',
    label: 'Calm',
    amplitudeScale: 0.42,
    steepnessScale: 0.35,
    speedScale: 0.72,
    foamBias: 0.78,
    sprayMultiplier: 0.6,
  },
  swell: {
    id: 'swell',
    label: 'Swell',
    amplitudeScale: 1.0,
    steepnessScale: 0.82,
    speedScale: 1.0,
    foamBias: 0.56,
    sprayMultiplier: 1.0,
  },
  choppy: {
    id: 'choppy',
    label: 'Choppy',
    amplitudeScale: 1.72,
    steepnessScale: 1.12,
    speedScale: 1.28,
    foamBias: 0.4,
    sprayMultiplier: 1.55,
  },
};
