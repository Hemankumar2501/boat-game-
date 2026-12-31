import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateRegionSailingTwist,
  getActiveRegion,
} from './regions';

test('getActiveRegion selects Seas 1-7 seamlessly by north coordinate', () => {
  assert.equal(getActiveRegion(0, -100).id, 'shiverglass');
  assert.equal(getActiveRegion(0, -1450).id, 'lanternfall');
  assert.equal(getActiveRegion(0, -2350).id, 'gallowgreen');
  assert.equal(getActiveRegion(0, -3250).id, 'thunderstair');
  assert.equal(getActiveRegion(0, -4150).id, 'mirrormere');
  assert.equal(getActiveRegion(0, -5050).id, 'cinder_shoals');
  assert.equal(getActiveRegion(0, -5950).id, 'undertow');
});

test('Cinder Shoals applies heat damage reduced by brace; Undertow applies spiral swirl', () => {
  const hotRaw = evaluateRegionSailingTwist('cinder_shoals', -10, -5050, 5, 0, [], [], 1.0, false);
  const hotBraced = evaluateRegionSailingTwist('cinder_shoals', -10, -5050, 5, 0, [], [], 1.0, true);
  assert.ok(hotRaw.heatDamage > 3.5);
  assert.ok(hotBraced.heatDamage < hotRaw.heatDamage * 0.5);

  const swirl = evaluateRegionSailingTwist('undertow', 120, -5980, 6, 0, [], [], 0.5, false);
  assert.ok(Math.hypot(swirl.swirlVx, swirl.swirlVz) > 1.0);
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
