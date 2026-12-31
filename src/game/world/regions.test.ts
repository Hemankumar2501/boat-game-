import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateRegionSailingTwist,
  getActiveRegion,
} from './regions';

test('getActiveRegion selects Seas 1-4 seamlessly by north coordinate', () => {
  assert.equal(getActiveRegion(0, -100).id, 'shiverglass');
  assert.equal(getActiveRegion(0, -1450).id, 'lanternfall');
  assert.equal(getActiveRegion(0, -2350).id, 'gallowgreen');
  assert.equal(getActiveRegion(0, -3250).id, 'thunderstair');
});

test('Lanternfall scales fog density inversely with Stern Lamp level', () => {
  const dark = evaluateRegionSailingTwist('lanternfall', 0, -1450, 8, 0, [], [], 0.016);
  const bright = evaluateRegionSailingTwist('lanternfall', 0, -1450, 8, 3, [], [], 0.016);
  assert.ok(dark.fogDensityOverride !== null && bright.fogDensityOverride !== null);
  assert.ok(bright.fogDensityOverride < dark.fogDensityOverride);
});

test('Gallowgreen kelp grabs slow ships and lets fast ships slice through', () => {
  const kelp = [{ x: 10, z: -2300, radius: 20 }];
  const slow = evaluateRegionSailingTwist('gallowgreen', 12, -2302, 3.0, 0, kelp, [], 0.1);
  assert.equal(slow.kelpGrabbed, true);
  assert.ok(slow.speedDragMul < 0.9);

  const fast = evaluateRegionSailingTwist('gallowgreen', 12, -2302, 12.5, 0, kelp, [], 0.1);
  assert.equal(fast.kelpGrabbed, false);
  assert.equal(fast.speedDragMul, 1.0);
});

test('Thunderstair waterspouts lift and boost ships riding inside', () => {
  const spouts = [{ x: 0, z: -3200, radius: 20, height: 100 }];
  const inside = evaluateRegionSailingTwist('thunderstair', 4, -3205, 10, 0, [], spouts, 0.1);
  assert.equal(inside.spoutRiding, true);
  assert.ok(inside.liftDeltaY > 0);
  assert.ok(inside.surgeBoost > 0);

  const outside = evaluateRegionSailingTwist('thunderstair', 100, -3205, 10, 0, [], spouts, 0.1);
  assert.equal(outside.spoutRiding, false);
});
