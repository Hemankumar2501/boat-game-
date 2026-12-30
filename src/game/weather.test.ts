import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialWeatherState,
  setWeatherMode,
  stepWeatherState,
  windAngleToDegrees,
  WEATHER_PRESETS,
} from './weather';
import { createInitialBoatState, stepBoatPhysics } from './boatPhysics';
import { SEA_PRESETS } from './types';

test('manual storm mode ramps rain, waves, wind, and reduces visibility', () => {
  const weather = createInitialWeatherState('clear');
  setWeatherMode(weather, 'storm');
  let effects = stepWeatherState(weather, 0.05);
  for (let i = 0; i < 120; i++) {
    effects = stepWeatherState(weather, 0.05);
  }
  assert.ok(effects.rainIntensity > 0.85, `expected heavy rain, got ${effects.rainIntensity}`);
  assert.ok(effects.windSpeedKnots > 20, `expected storm wind, got ${effects.windSpeedKnots}`);
  assert.ok(weather.waveAmpBonus > 1.5, 'storm should raise wave amplitude bonus');
  assert.ok(weather.visibilityMeters < 350, 'storm should significantly reduce visibility');
});

test('fog mode dramatically increases fog density override and drops visibility', () => {
  const weather = createInitialWeatherState('clear');
  setWeatherMode(weather, 'fog');
  for (let i = 0; i < 120; i++) {
    stepWeatherState(weather, 0.05);
  }
  assert.ok(weather.fogBlend > 0.9, 'fog blend should engage');
  assert.ok(weather.fogDensityOverride > 0.012, 'dense fog override should be high');
  assert.ok(weather.visibilityMeters < 220, 'visibility should drop in dense fog');
});

test('auto weather cycle progresses naturally between weather presets', () => {
  const weather = createInitialWeatherState('auto');
  const startPreset = weather.activePreset;
  // Advance past one 28-second segment
  for (let i = 0; i < 600; i++) {
    stepWeatherState(weather, 0.05);
  }
  assert.notEqual(weather.activePreset, startPreset, 'auto weather should transition to next preset');
  assert.ok(Number.isFinite(weather.windSpeedKnots));
});

test('crosswind pushes boat sideways (leeway drift) and headwind slows boat vs tailwind', () => {
  // Pure Eastward crosswind pushing toward +X while boat faces North (-Z)
  const crossWind = {
    windDirX: 1,
    windDirZ: 0,
    windSpeedKnots: 32,
    windAngleRad: Math.PI / 2,
    driftFactor: 0.35,
    turnTurbulence: 0,
    rainIntensity: 0.5,
    visibilityMeters: 250,
    gustPhase: 0,
  };
  const boatCross = createInitialBoatState();
  for (let i = 0; i < 120; i++) {
    stepBoatPhysics(boatCross, { throttle: 0.4, steer: 0, boost: false }, i * 0.016, 0.016, SEA_PRESETS.calm, crossWind);
  }
  assert.ok(boatCross.x > 0.4, `expected boat to drift eastward (+X) from crosswind, got x=${boatCross.x}`);

  // Compare tailwind vs headwind speed on North (-Z) heading
  const boatTailwind = createInitialBoatState();
  const boatHeadwind = createInitialBoatState();
  const tailwind = { ...crossWind, windDirX: 0, windDirZ: -1 };
  const headwind = { ...crossWind, windDirX: 0, windDirZ: 1 };

  for (let i = 0; i < 180; i++) {
    stepBoatPhysics(boatTailwind, { throttle: 1, steer: 0, boost: false }, i * 0.016, 0.016, SEA_PRESETS.calm, tailwind);
    stepBoatPhysics(boatHeadwind, { throttle: 1, steer: 0, boost: false }, i * 0.016, 0.016, SEA_PRESETS.calm, headwind);
  }
  assert.ok(
    boatTailwind.speed > boatHeadwind.speed + 1.0,
    `expected tailwind (${boatTailwind.speed}) to be faster than headwind (${boatHeadwind.speed})`,
  );
});

test('wind angle converts cleanly to compass degrees', () => {
  assert.equal(Math.round(windAngleToDegrees(0)), 0);
  assert.equal(Math.round(windAngleToDegrees(Math.PI / 2)), 90);
  assert.equal(Math.round(windAngleToDegrees(Math.PI)), 180);
  assert.equal(WEATHER_PRESETS.storm.rainIntensity, 1);
});
