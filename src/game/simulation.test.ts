import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialBoatState,
  stepBoatPhysics,
  headingToCompassDegrees,
  degreesToCardinal,
  computeHudSnapshot,
} from './boatPhysics';
import { sampleWave, sampleWaveHeight } from './waves';
import { SEA_PRESETS } from './types';

test('wave height matches full sampleWave height and produces unit normal', () => {
  const preset = SEA_PRESETS.swell;
  const h = sampleWaveHeight(12.5, -34.2, 4.7, preset.amplitudeScale, preset.speedScale);
  const full = sampleWave(12.5, -34.2, 4.7, preset);

  assert.ok(Math.abs(h - full.height) < 1e-6, 'heights should match identically');
  const normLen = Math.hypot(full.normalX, full.normalY, full.normalZ);
  assert.ok(Math.abs(normLen - 1.0) < 1e-5, 'surface normal should be unit length');
  assert.ok(full.normalY > 0.2, 'wave normal should point upward');
});

test('choppy sea state yields larger wave variance than calm', () => {
  let calmEnergy = 0;
  let choppyEnergy = 0;
  for (let i = 0; i < 40; i++) {
    const x = i * 4.3;
    const z = -i * 2.7;
    calmEnergy += Math.abs(sampleWaveHeight(x, z, 2.0, SEA_PRESETS.calm.amplitudeScale, 1));
    choppyEnergy += Math.abs(sampleWaveHeight(x, z, 2.0, SEA_PRESETS.choppy.amplitudeScale, 1));
  }
  assert.ok(choppyEnergy > calmEnergy * 3.0, 'choppy waves should be significantly larger than calm');
});

test('boat survives idle buoyancy on waves without diverging', () => {
  const boat = createInitialBoatState();
  const input = { throttle: 0, steer: 0, boost: false };
  for (let i = 0; i < 300; i++) {
    stepBoatPhysics(boat, input, i * 0.016, 0.016, SEA_PRESETS.swell);
  }
  assert.ok(Number.isFinite(boat.x) && Number.isFinite(boat.y) && Number.isFinite(boat.z));
  assert.ok(Math.abs(boat.y) < 3.0, 'boat should stay on wave surface');
  assert.ok(Math.abs(boat.pitch) < 0.8 && Math.abs(boat.roll) < 0.8, 'boat angles stay bounded');
});

test('forward throttle accelerates boat North (-Z) and accumulates distance', () => {
  const boat = createInitialBoatState();
  const input = { throttle: 1, steer: 0, boost: false };
  for (let i = 0; i < 240; i++) {
    stepBoatPhysics(boat, input, i * 0.016, 0.016, SEA_PRESETS.calm);
  }
  assert.ok(boat.speed > 6, `expected speed > 6 m/s, got ${boat.speed}`);
  assert.ok(boat.z < -10, `expected boat to move North (-Z), got z=${boat.z}`);
  assert.ok(boat.distanceMeters > 10, 'distance traveled should increase');
});

test('steering right rotates heading clockwise and turns compass East', () => {
  const boat = createInitialBoatState();
  const input = { throttle: 1, steer: 1, boost: false };
  for (let i = 0; i < 120; i++) {
    stepBoatPhysics(boat, input, i * 0.016, 0.016, SEA_PRESETS.calm);
  }
  const deg = headingToCompassDegrees(boat.heading);
  assert.ok(deg > 15 && deg < 180, `expected Eastward heading, got ${deg}`);
  assert.ok(boat.x > 1, `expected boat to curve rightward (+X), got ${boat.x}`);
});

test('reverse throttle drives boat astern (+Z)', () => {
  const boat = createInitialBoatState();
  const input = { throttle: -1, steer: 0, boost: false };
  for (let i = 0; i < 120; i++) {
    stepBoatPhysics(boat, input, i * 0.016, 0.016, SEA_PRESETS.calm);
  }
  assert.ok(boat.speed < -1.5, `expected negative speed, got ${boat.speed}`);
  assert.ok(boat.z > 1, `expected boat to move South (+Z), got ${boat.z}`);
});

test('compass conversion and HUD snapshot format cleanly', () => {
  assert.equal(Math.round(headingToCompassDegrees(0)), 0);
  assert.equal(degreesToCardinal(0), 'N');
  assert.equal(degreesToCardinal(90), 'E');
  assert.equal(degreesToCardinal(180), 'S');
  assert.equal(degreesToCardinal(270), 'W');
  assert.equal(degreesToCardinal(359), 'N');

  const boat = createInitialBoatState();
  boat.speed = 10; // ~19.4 knots
  boat.distanceMeters = 1852; // 1 NM
  const snap = computeHudSnapshot(boat, false);
  assert.equal(Math.round(snap.speedKnots), 19);
  assert.equal(snap.distanceNm, 1);
  assert.equal(snap.cardinal, 'N');
});
