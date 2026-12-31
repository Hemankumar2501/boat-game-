/**
 * Fixed 60 Hz simulation accumulator (pure TS, zero allocations).
 * Clamps frame spikes so tab switches or software-GL hitches never explode physics.
 */

export const FIXED_STEP_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
export const MAX_SUBSTEPS = 4;

export interface FixedStepClock {
  accumulator: number;
  simTime: number;
  stepsExecuted: number;
}

export function createFixedStepClock(initialSimTime = 0): FixedStepClock {
  return {
    accumulator: 0,
    simTime: initialSimTime,
    stepsExecuted: 0,
  };
}

export function resetFixedStepClock(clock: FixedStepClock): void {
  clock.accumulator = 0;
  clock.simTime = 0;
  clock.stepsExecuted = 0;
}

/**
 * Advances simulation in deterministic FIXED_STEP_DT (60 Hz) chunks.
 * Returns number of fixed steps executed during this frame.
 */
export function advanceFixedStep(
  clock: FixedStepClock,
  rawFrameDt: number,
  onStep: (fixedDt: number, simTime: number) => void,
  fixedDt = FIXED_STEP_DT,
  maxFrameDt = MAX_FRAME_DT,
  maxSubsteps = MAX_SUBSTEPS,
): number {
  const clampedDt = Math.min(Math.max(rawFrameDt, 0), maxFrameDt);
  clock.accumulator += clampedDt;

  let steps = 0;
  while (clock.accumulator >= fixedDt && steps < maxSubsteps) {
    clock.simTime += fixedDt;
    onStep(fixedDt, clock.simTime);
    clock.accumulator -= fixedDt;
    steps++;
  }

  // Prevent residual spiral buildup when running far below 60 fps
  if (steps >= maxSubsteps && clock.accumulator > fixedDt) {
    clock.accumulator = fixedDt * 0.5;
  }

  clock.stepsExecuted += steps;
  return steps;
}
