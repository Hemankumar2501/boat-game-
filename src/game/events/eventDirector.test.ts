import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEventDirector,
  pickNextEventId,
  spawnWorldEvent,
  stepEventDirector,
} from './eventDirector';

test('event director never repeats the last 3 events across 50 picks', () => {
  const dir = createEventDirector(60);
  let seed = 1337;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 50; i++) {
    const recent3 = dir.recentIds.slice(-3);
    const next = pickNextEventId(dir, 'Storm', true, rng);
    assert.ok(!recent3.includes(next), `Event ${next} repeated within last 3: [${recent3.join(', ')}]`);
    dir.recentIds.push(next);
  }
});

test('event director stays silent during combat and resolves rewards on contact', () => {
  const dir = createEventDirector(1.0);
  const resCombat = stepEventDirector(dir, 0, 0, 0, false, 2.0, true, 'Clear', false);
  assert.equal(resCombat.type, 'none');
  assert.equal(dir.activeEvent, null);

  // Trigger bottle event and sail right into it
  const ev = spawnWorldEvent(dir, 'bottle_chart', 0, 0, 0, () => 0.5);
  const outcome = stepEventDirector(dir, ev.x, ev.z, 0, false, 0.1, false, 'Clear', false);
  assert.equal(outcome.type, 'completed');
  assert.equal(outcome.shells, 18);
  assert.equal(outcome.stories, 1);
  assert.equal(dir.activeEvent, null);
});

test('rogue wave rewards bracing or bow head-on and damages broadside hits', () => {
  const dir = createEventDirector(60);
  const ev = spawnWorldEvent(dir, 'rogue_wave', 0, 0, 0, () => 0.5);
  // Facing North (0) head-on toward wave spawned ahead (-Z)
  const good = stepEventDirector(dir, ev.x, ev.z + 10, 0, false, 0.1, false, 'Storm', false);
  assert.equal(good.type, 'rogue_braced');
  assert.equal(good.hullDamage, 0);

  // Now side-on without bracing
  const ev2 = spawnWorldEvent(dir, 'rogue_wave', 0, 0, 0, () => 0.5);
  const bad = stepEventDirector(dir, ev2.x, ev2.z + 10, Math.PI / 2, false, 0.1, false, 'Storm', false);
  assert.equal(bad.type, 'rogue_hit');
  assert.equal(bad.hullDamage, 15);
});
