import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFixedStep, createFixedStepClock, FIXED_STEP_DT, MAX_SUBSTEPS } from './fixedStep';

test('fixed step accumulates partial frames and executes exact 60 Hz ticks', () => {
  const clock = createFixedStepClock();
  const seenDts: number[] = [];

  // Half a frame -> 0 steps
  assert.equal(
    advanceFixedStep(clock, FIXED_STEP_DT * 0.5, (dt) => seenDts.push(dt)),
    0,
  );
  // Another 0.6 frame -> 1 step
  assert.equal(
    advanceFixedStep(clock, FIXED_STEP_DT * 0.6, (dt) => seenDts.push(dt)),
    1,
  );
  assert.equal(seenDts.length, 1);
  assert.ok(Math.abs(seenDts[0] - FIXED_STEP_DT) < 1e-9);
});

test('fixed step clamps huge frame spikes and caps substeps to avoid spiral of death', () => {
  const clock = createFixedStepClock();
  const steps = advanceFixedStep(clock, 5.0, () => {});
  assert.ok(steps <= MAX_SUBSTEPS, `expected <= ${MAX_SUBSTEPS} steps, got ${steps}`);
  assert.ok(clock.simTime <= MAX_SUBSTEPS * FIXED_STEP_DT + 1e-9);
});
