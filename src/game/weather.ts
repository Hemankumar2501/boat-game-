import type { WeatherEffects, WeatherMode } from './types';

export interface WeatherPreset {
  id: Exclude<WeatherMode, 'auto'>;
  label: string;
  baseWindKnots: number;
  gustAmplitudeKnots: number;
  rainIntensity: number; // 0..1
  fogMultiplier: number; // scales base atmosphere fog density
  fogDensityOverride: number | null; // explicit heavy fog density when set
  waveAmpBonus: number; // multiplier applied to sea preset
  waveSteepBonus: number;
  waveSpeedBonus: number;
  foamBiasOffset: number; // negative = more whitecaps
  skyDarken: number; // 0 (clear) .. 0.72 (dark storm overcast)
  cloudOpacity: number; // 0..1
  visibilityMeters: number; // approximate clear sightline
  lightningRate: number; // flashes per minute
  driftFactor: number; // lateral leeway strength
  turnTurbulence: number; // subtle yaw gustiness
  boatLightBoost: number; // extra nav/lantern glow in low visibility
}

export const WEATHER_PRESETS: Record<Exclude<WeatherMode, 'auto'>, WeatherPreset> = {
  clear: {
    id: 'clear',
    label: 'Clear',
    baseWindKnots: 6,
    gustAmplitudeKnots: 2.5,
    rainIntensity: 0,
    fogMultiplier: 1.0,
    fogDensityOverride: null,
    waveAmpBonus: 1.0,
    waveSteepBonus: 1.0,
    waveSpeedBonus: 1.0,
    foamBiasOffset: 0.0,
    skyDarken: 0.0,
    cloudOpacity: 0.34,
    visibilityMeters: 2400,
    lightningRate: 0,
    driftFactor: 0.05,
    turnTurbulence: 0.0,
    boatLightBoost: 0.0,
  },
  breezy: {
    id: 'breezy',
    label: 'Breezy',
    baseWindKnots: 18,
    gustAmplitudeKnots: 6.0,
    rainIntensity: 0,
    fogMultiplier: 1.15,
    fogDensityOverride: null,
    waveAmpBonus: 1.28,
    waveSteepBonus: 1.18,
    waveSpeedBonus: 1.14,
    foamBiasOffset: -0.09,
    skyDarken: 0.14,
    cloudOpacity: 0.56,
    visibilityMeters: 1650,
    lightningRate: 0,
    driftFactor: 0.16,
    turnTurbulence: 0.06,
    boatLightBoost: 0.1,
  },
  fog: {
    id: 'fog',
    label: 'Fog',
    baseWindKnots: 8,
    gustAmplitudeKnots: 2.5,
    rainIntensity: 0.08,
    fogMultiplier: 1.0,
    fogDensityOverride: 0.0175,
    waveAmpBonus: 0.88,
    waveSteepBonus: 0.82,
    waveSpeedBonus: 0.9,
    foamBiasOffset: 0.04,
    skyDarken: 0.28,
    cloudOpacity: 0.88,
    visibilityMeters: 115,
    lightningRate: 0,
    driftFactor: 0.06,
    turnTurbulence: 0.02,
    boatLightBoost: 1.45,
  },
  storm: {
    id: 'storm',
    label: 'Storm',
    baseWindKnots: 31,
    gustAmplitudeKnots: 10.5,
    rainIntensity: 1.0,
    fogMultiplier: 1.0,
    fogDensityOverride: 0.0092,
    waveAmpBonus: 1.82,
    waveSteepBonus: 1.32,
    waveSpeedBonus: 1.36,
    foamBiasOffset: -0.22,
    skyDarken: 0.68,
    cloudOpacity: 0.96,
    visibilityMeters: 210,
    lightningRate: 5.5,
    driftFactor: 0.34,
    turnTurbulence: 0.22,
    boatLightBoost: 2.2,
  },
};

const AUTO_SEQUENCE: Array<Exclude<WeatherMode, 'auto'>> = [
  'clear',
  'breezy',
  'fog',
  'storm',
  'breezy',
  'clear',
];

const AUTO_SEGMENT_SECONDS = 28;

export interface WeatherState {
  mode: WeatherMode;
  activePreset: Exclude<WeatherMode, 'auto'>;
  cycleTimer: number;
  cycleIndex: number;
  simTime: number;
  windAngleRad: number; // Direction wind blows TOWARD (radians, 0 = blowing South? We define 0 = East/+X, CCW)
  windTargetAngleRad: number;
  windSpeedKnots: number;
  rainIntensity: number;
  fogDensityOverride: number; // blended explicit density
  fogBlend: number; // 0 = use atmosphere base, 1 = use fogDensityOverride
  waveAmpBonus: number;
  waveSteepBonus: number;
  waveSpeedBonus: number;
  foamBiasOffset: number;
  skyDarken: number;
  cloudOpacity: number;
  visibilityMeters: number;
  driftFactor: number;
  turnTurbulence: number;
  boatLightBoost: number;
  lightningFlash: number; // 0..1 visual flash
  lightningCooldown: number;
  thunderPending: number; // > 0 means emit thunder event this tick
  thunderDelayTimer: number;
}

export function createInitialWeatherState(mode: WeatherMode = 'clear'): WeatherState {
  const activePreset = mode === 'auto' ? 'clear' : mode;
  const p = WEATHER_PRESETS[activePreset];
  return {
    mode,
    activePreset,
    cycleTimer: 0,
    cycleIndex: 0,
    simTime: 0,
    windAngleRad: 0.62,
    windTargetAngleRad: 0.62,
    windSpeedKnots: p.baseWindKnots,
    rainIntensity: p.rainIntensity,
    fogDensityOverride: p.fogDensityOverride ?? 0.0012,
    fogBlend: p.fogDensityOverride !== null ? 1 : 0,
    waveAmpBonus: p.waveAmpBonus,
    waveSteepBonus: p.waveSteepBonus,
    waveSpeedBonus: p.waveSpeedBonus,
    foamBiasOffset: p.foamBiasOffset,
    skyDarken: p.skyDarken,
    cloudOpacity: p.cloudOpacity,
    visibilityMeters: p.visibilityMeters,
    driftFactor: p.driftFactor,
    turnTurbulence: p.turnTurbulence,
    boatLightBoost: p.boatLightBoost,
    lightningFlash: 0,
    lightningCooldown: 4.5,
    thunderPending: 0,
    thunderDelayTimer: -1,
  };
}

export function setWeatherMode(state: WeatherState, mode: WeatherMode): void {
  state.mode = mode;
  if (mode !== 'auto') {
    state.activePreset = mode;
  }
}

/**
 * Advances dynamic weather evolution, wind gusts, fog banks, rain intensity,
 * and storm lightning/thunder timers using frame-rate-independent damping.
 */
export function stepWeatherState(state: WeatherState, rawDt: number): WeatherEffects {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.simTime += dt;
  state.thunderPending = 0;

  if (state.mode === 'auto') {
    state.cycleTimer += dt;
    if (state.cycleTimer >= AUTO_SEGMENT_SECONDS) {
      state.cycleTimer = 0;
      state.cycleIndex = (state.cycleIndex + 1) % AUTO_SEQUENCE.length;
      state.activePreset = AUTO_SEQUENCE[state.cycleIndex];
      // Shift wind direction smoothly on each weather front
      state.windTargetAngleRad += (Math.sin(state.cycleIndex * 2.1) * 0.95 + 0.45);
    }
  } else {
    state.activePreset = state.mode;
    // Gently wander wind direction even inside manual modes
    state.windTargetAngleRad += Math.sin(state.simTime * 0.09) * 0.015 * dt;
  }

  const p = WEATHER_PRESETS[state.activePreset];
  const blendRate = state.mode === 'auto' ? 0.35 : 0.92;
  const k = 1 - Math.exp(-blendRate * dt);
  const fastK = 1 - Math.exp(-1.4 * dt);

  // Organic wind gusts (two layered slow waves)
  const gust =
    Math.sin(state.simTime * 0.58) * 0.58 +
    Math.sin(state.simTime * 1.43 + 1.3) * 0.42;
  const targetWind = Math.max(2, p.baseWindKnots + gust * p.gustAmplitudeKnots);
  state.windSpeedKnots += (targetWind - state.windSpeedKnots) * fastK;
  state.windAngleRad += (state.windTargetAngleRad - state.windAngleRad) * (1 - Math.exp(-0.22 * dt));

  state.rainIntensity += (p.rainIntensity - state.rainIntensity) * k;
  const targetFogBlend = p.fogDensityOverride !== null ? 1 : 0;
  state.fogBlend += (targetFogBlend - state.fogBlend) * k;
  if (p.fogDensityOverride !== null) {
    state.fogDensityOverride += (p.fogDensityOverride - state.fogDensityOverride) * k;
  }

  state.waveAmpBonus += (p.waveAmpBonus - state.waveAmpBonus) * k;
  state.waveSteepBonus += (p.waveSteepBonus - state.waveSteepBonus) * k;
  state.waveSpeedBonus += (p.waveSpeedBonus - state.waveSpeedBonus) * k;
  state.foamBiasOffset += (p.foamBiasOffset - state.foamBiasOffset) * k;
  state.skyDarken += (p.skyDarken - state.skyDarken) * k;
  state.cloudOpacity += (p.cloudOpacity - state.cloudOpacity) * k;
  state.visibilityMeters += (p.visibilityMeters - state.visibilityMeters) * k;
  state.driftFactor += (p.driftFactor - state.driftFactor) * k;
  state.turnTurbulence += (p.turnTurbulence - state.turnTurbulence) * k;
  state.boatLightBoost += (p.boatLightBoost - state.boatLightBoost) * k;

  // Lightning flashes & delayed thunder rumble in active storms
  state.lightningFlash = Math.max(0, state.lightningFlash * Math.exp(-7.5 * dt));
  if (p.lightningRate > 0 && state.rainIntensity > 0.45) {
    state.lightningCooldown -= dt;
    if (state.lightningCooldown <= 0) {
      state.lightningFlash = 0.85;
      // Pseudo-random interval around lightningRate
      const jitter = 0.65 + 0.7 * (0.5 + 0.5 * Math.sin(state.simTime * 11.73));
      state.lightningCooldown = (60 / p.lightningRate) * jitter;
      state.thunderDelayTimer = 0.65 + 0.75 * (0.5 + 0.5 * Math.cos(state.simTime * 5.21));
    }
  } else {
    state.lightningCooldown = 4.0;
  }

  if (state.thunderDelayTimer >= 0) {
    state.thunderDelayTimer -= dt;
    if (state.thunderDelayTimer <= 0) {
      state.thunderDelayTimer = -1;
      state.thunderPending = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(state.simTime * 3.1));
    }
  }

  // Unit vector pointing in the direction the wind is blowing TOWARD (XZ plane)
  const windDirX = Math.sin(state.windAngleRad);
  const windDirZ = -Math.cos(state.windAngleRad);

  return {
    windDirX,
    windDirZ,
    windSpeedKnots: state.windSpeedKnots,
    windAngleRad: state.windAngleRad,
    driftFactor: state.driftFactor,
    turnTurbulence: state.turnTurbulence,
    rainIntensity: state.rainIntensity,
    visibilityMeters: state.visibilityMeters,
    gustPhase: state.simTime,
  };
}

/**
 * Converts wind blowing-toward angle (radians, 0 = North/-Z, positive = East/+X)
 * into compass direction degrees 0..359.
 */
export function windAngleToDegrees(angleRad: number): number {
  const deg = ((angleRad * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}
