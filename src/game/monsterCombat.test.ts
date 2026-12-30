import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialBoatState, stepBoatPhysics } from './boatPhysics';
import {
  createInitialCombatState,
  firePlayerShot,
  getMonsterHitCenter,
  MONSTER_CONSTANTS,
  repairBoat,
  stepMonsterCombat,
  toggleMonsterSpawner,
} from './monsterCombat';
import { SEA_PRESETS } from './types';

function advance(
  state: ReturnType<typeof createInitialCombatState>,
  boat: ReturnType<typeof createInitialBoatState>,
  seconds: number,
  input = { throttle: 0, steer: 0, boost: false },
  startTime = 0,
  rng = () => 0.3,
) {
  const dt = 0.05;
  const steps = Math.ceil(seconds / dt);
  const seenEvents: ReturnType<typeof stepMonsterCombat> = [];
  let t = startTime;
  for (let i = 0; i < steps; i++) {
    stepBoatPhysics(boat, input, t, dt, SEA_PRESETS.calm);
    const evs = stepMonsterCombat(state, boat, t, dt, 1.0, 1.0, rng);
    seenEvents.push(...evs);
    t += dt;
  }
  return { time: t, events: seenEvents };
}

test('monster spawner toggles monster on and sends it away on second click', () => {
  const boat = createInitialBoatState();
  const combat = createInitialCombatState();

  assert.equal(combat.phase, 'inactive');
  const first = toggleMonsterSpawner(combat, boat, 0);
  assert.equal(first, 'spawned');
  assert.equal(combat.phase, 'spawning');

  advance(combat, boat, 2.0);
  assert.equal(combat.phase, 'active');
  assert.equal(combat.monsterHp, 5);

  const second = toggleMonsterSpawner(combat, boat, 2.0);
  assert.equal(second, 'dismissed');
  assert.equal(combat.phase, 'despawning');

  advance(combat, boat, 2.0);
  assert.equal(combat.phase, 'inactive');
});

test('shooting monster enforces strict 30s reload and kills monster in 5 direct hits', () => {
  const boat = createInitialBoatState();
  const combat = createInitialCombatState();
  toggleMonsterSpawner(combat, boat, 0);
  let t = advance(combat, boat, 2.0).time;

  for (let hit = 1; hit <= 5; hit++) {
    assert.equal(combat.ammo, 1, `should have 1 round loaded before hit ${hit}`);
    const target = getMonsterHitCenter(combat);
    const fired = firePlayerShot(combat, boat.x, boat.y + 1.5, boat.z - 2, target.x, target.y, target.z);
    assert.equal(fired, true);
    assert.equal(combat.ammo, 0);
    assert.ok(Math.abs(combat.reloadTimer - 30.0) < 1e-6, 'reload timer must be exactly 30 seconds');

    // Cannot fire again while reloading!
    const blocked = firePlayerShot(combat, boat.x, boat.y + 1.5, boat.z - 2, target.x, target.y, target.z);
    assert.equal(blocked, false);

    // Shot hits within ~1s
    const afterShot = advance(combat, boat, 1.5, { throttle: 0, steer: 0, boost: false }, t);
    t = afterShot.time;
    assert.ok(afterShot.events.some((e) => e.type === 'monster_hit'), `expected monster_hit on shot ${hit}`);
    assert.equal(combat.monsterHp, 5 - hit);

    if (hit < 5) {
      // Keep test boat alive while stationary during the 30s reload check
      for (let s = 0; s < 15; s++) {
        combat.boatHp = 100;
        combat.boatSunk = false;
        t = advance(combat, boat, 1.0, { throttle: 0, steer: 0, boost: false }, t).time;
      }
      assert.equal(combat.ammo, 0, 'should still be reloading at 16.5s');
      for (let s = 0; s < 14; s++) {
        combat.boatHp = 100;
        combat.boatSunk = false;
        t = advance(combat, boat, 1.0, { throttle: 0, steer: 0, boost: false }, t).time;
      }
      combat.boatHp = 100;
      combat.boatSunk = false;
      const afterReload = advance(combat, boat, 0.5, { throttle: 0, steer: 0, boost: false }, t);
      t = afterReload.time;
      assert.equal(combat.ammo, 1, 'round should be reloaded after 30 seconds');
    } else {
      assert.equal(combat.phase, 'dead', 'monster must die on 5th direct hit');
      assert.equal(combat.killsCount, 1);
    }
  }
});

test('monster throws fish with a 5-second gap and varies attack patterns', () => {
  const boat = createInitialBoatState();
  const combat = createInitialCombatState();
  toggleMonsterSpawner(combat, boat, 0);

  let seq = 0;
  const rng = () => {
    seq = (seq + 0.37) % 1;
    return seq;
  };

  const throwTimes: number[] = [];
  const patterns = new Set<string>();
  const dt = 0.05;
  let t = 0;

  for (let i = 0; i < 620; i++) {
    stepBoatPhysics(boat, { throttle: 0.7, steer: i % 140 > 70 ? 0.5 : -0.3, boost: false }, t, dt, SEA_PRESETS.calm);
    const evs = stepMonsterCombat(combat, boat, t, dt, 1.0, 1.0, rng);
    for (const ev of evs) {
      if (ev.type === 'monster_throw') {
        throwTimes.push(t);
        patterns.add(ev.pattern);
      }
    }
    combat.boatHp = 100;
    combat.boatSunk = false;
    t += dt;
  }

  assert.ok(throwTimes.length >= 4, `expected at least 4 throws, got ${throwTimes.length}`);
  for (let i = 1; i < throwTimes.length; i++) {
    const gap = throwTimes[i] - throwTimes[i - 1];
    assert.ok(gap >= 4.75 && gap <= 5.25, `expected ~5s gap between throws, got ${gap.toFixed(2)}s`);
  }
  assert.ok(patterns.size >= 2, `expected varied attack patterns, got ${Array.from(patterns).join(', ')}`);
});

test('stationary boat takes fish damage while dodging slowly restores boat health', () => {
  // 1. Stationary boat gets hit and loses HP
  const boatHit = createInitialBoatState();
  const combatHit = createInitialCombatState();
  toggleMonsterSpawner(combatHit, boatHit, 0);
  const resHit = advance(combatHit, boatHit, 10.0, { throttle: 0, steer: 0, boost: false }, 0, () => 0.01);
  assert.ok(resHit.events.some((e) => e.type === 'fish_hit_boat'), 'expected fish to hit stationary boat');
  assert.ok(combatHit.boatHp < MONSTER_CONSTANTS.boatMaxHp);

  // 2. Dodging fish by accelerating & turning away heals damaged boat slowly
  const boatDodge = createInitialBoatState();
  const combatDodge = createInitialCombatState();
  combatDodge.boatHp = 60;
  toggleMonsterSpawner(combatDodge, boatDodge, 0);
  // Move fast and steer hard to dodge incoming fish
  let t = advance(combatDodge, boatDodge, 3.0, { throttle: 1, steer: 0, boost: false }, 0, () => 0.05).time;
  const dodgeRes = advance(combatDodge, boatDodge, 6.0, { throttle: 1, steer: 1, boost: true }, t, () => 0.05);
  assert.ok(dodgeRes.events.some((e) => e.type === 'fish_dodged'), 'expected player turning hard to dodge fish');
  assert.ok(combatDodge.boatHp > 60, `expected slow health regen after dodge, got ${combatDodge.boatHp}`);

  // 3. Repair restores full HP and ammo
  combatHit.boatSunk = true;
  combatHit.boatHp = 0;
  combatHit.ammo = 0;
  repairBoat(combatHit);
  assert.equal(combatHit.boatHp, 100);
  assert.equal(combatHit.boatSunk, false);
  assert.equal(combatHit.ammo, 1);
});

test('ice meteor launches directly from the supplied monster mouth world position', () => {
  const boat = createInitialBoatState();
  const combat = createInitialCombatState();
  toggleMonsterSpawner(combat, boat, 0);
  const mouth = { x: 12.5, y: 8.75, z: -31.2 };
  combat.mouthWorldPos = mouth;

  let t = 0;
  let launched: ReturnType<typeof stepMonsterCombat>[number] | undefined;
  for (let i = 0; i < 120; i++) {
    combat.mouthWorldPos = mouth;
    const evs = stepMonsterCombat(combat, boat, t, 0.05, 1.0, 1.0, () => 0.1);
    const th = evs.find((e) => e.type === 'monster_throw');
    if (th) {
      launched = th;
      break;
    }
    t += 0.05;
  }

  assert.ok(launched && launched.type === 'monster_throw', 'expected meteor launch event');
  assert.equal(launched.x, mouth.x);
  assert.equal(launched.y, mouth.y);
  assert.equal(launched.z, mouth.z);
});
