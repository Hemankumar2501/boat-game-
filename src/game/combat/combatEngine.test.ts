import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialBoatState, stepBoatPhysics } from '../boatPhysics';
import { SEA_PRESETS } from '../types';
import { COMBAT_CONFIG } from './combatConfig';
import {
  applyProgressionToCombat,
  attemptPerfectReload,
  createInitialCombatState,
  fireBowChaser,
  fireBroadside,
  getMonsterHitCenter,
  stepCombat,
  toggleMonsterSpawner,
  triggerBellOrHorn,
} from './combatEngine';

function stepFor(
  state: ReturnType<typeof createInitialCombatState>,
  boat: ReturnType<typeof createInitialBoatState>,
  seconds: number,
  boatInput = { throttle: 0, steer: 0, boost: false, brace: false },
  combatInput = { repairHeld: false, bowChargeHeld: false },
  startT = 0,
  rng = () => 0.3,
) {
  const dt = 1 / 60;
  const n = Math.round(seconds / dt);
  const events: ReturnType<typeof stepCombat> = [];
  let t = startT;
  for (let i = 0; i < n; i++) {
    stepBoatPhysics(boat, boatInput, t, dt, SEA_PRESETS.calm);
    events.push(...stepCombat(state, boat, t, dt, 1, 1, combatInput, rng));
    t += dt;
  }
  return { t, events };
}

test('broadsides fire 3-ball volleys with 6s reload and bow chaser uses 3.5s reload', () => {
  const boat = createInitialBoatState();
  const state = createInitialCombatState();
  toggleMonsterSpawner(state, boat, 0);
  stepFor(state, boat, 1.8);

  assert.equal(fireBroadside(state, boat, 'port'), 'fired');
  assert.equal(state.shots.filter((s) => s.active && s.kind === 'broadside').length, 3);
  assert.equal(state.port.remaining, COMBAT_CONFIG.broadsideReloadSec);
  assert.equal(state.starboard.remaining, 0);

  const hc = getMonsterHitCenter(state);
  assert.equal(fireBowChaser(state, boat, boat.x, boat.y + 2, boat.z - 4, hc.x, hc.y, hc.z, 0), 'fired');
  assert.equal(state.bow.remaining, COMBAT_CONFIG.bowReloadSec);
});

test('perfect reload cuts remaining time by 40% and awards Resolve; missing adds +0.5s', () => {
  const boat = createInitialBoatState();
  const state = createInitialCombatState();
  state.bow.remaining = 3.5 * 0.28; // elapsed ratio 0.72 -> inside [0.62, 0.84]!
  const before = state.bow.remaining;
  assert.equal(attemptPerfectReload(state, 'bow'), 'perfect');
  assert.ok(Math.abs(state.bow.remaining - before * (1 - COMBAT_CONFIG.perfectReloadCutFraction)) < 1e-4);
  assert.equal(state.resolve, COMBAT_CONFIG.resolvePerfectReloadGain);

  // Miss window -> +0.5s penalty
  state.port.remaining = 6.0 * 0.8; // elapsed ratio 0.20 -> too early!
  const beforePort = state.port.remaining;
  assert.equal(attemptPerfectReload(state, 'port'), 'jammed');
  assert.ok(Math.abs(state.port.remaining - (beforePort + COMBAT_CONFIG.perfectReloadMissPenaltySec)) < 1e-4);
});

test('charged shot deals heavy damage and triggers hit-stop', () => {
  const boat = createInitialBoatState();
  const state = createInitialCombatState();
  toggleMonsterSpawner(state, boat, 0);
  const { t } = stepFor(state, boat, 2.0);
  const hc = getMonsterHitCenter(state);
  const startHp = state.monsterHp;

  assert.equal(fireBowChaser(state, boat, boat.x, boat.y + 2, boat.z - 4, hc.x, hc.y, hc.z, 1.2), 'fired');
  const res = stepFor(state, boat, 1.0, undefined, undefined, t);
  const hit = res.events.find((e) => e.type === 'monster_hit');
  assert.ok(hit && hit.type === 'monster_hit' && hit.heavy);
  assert.ok(state.monsterHp <= startHp - 20, `expected heavy charged hit damage, hp=${state.monsterHp}`);
});

test('dodge gives Resolve instead of healing HP, and brace cuts damage by 60%', () => {
  // 1. Dodge awards Resolve and does NOT restore HP
  const boatD = createInitialBoatState();
  const stateD = createInitialCombatState();
  stateD.boatHp = 60;
  toggleMonsterSpawner(stateD, boatD, 0);
  const s1 = stepFor(stateD, boatD, 3.0, { throttle: 1, steer: 0, boost: false, brace: false });
  const s2 = stepFor(stateD, boatD, 6.0, { throttle: 1, steer: 1, boost: true, brace: false }, undefined, s1.t);
  assert.ok(s2.events.some((e) => e.type === 'fish_dodged'));
  assert.equal(stateD.boatHp, 60, 'dodging must NOT heal HP in Phase 1');
  assert.ok(stateD.resolve > 0, 'dodging must grant Resolve');

  // 2. Brace cuts meteor hit damage by 60% (20 -> 8)
  const boatB = createInitialBoatState();
  const stateB = createInitialCombatState();
  toggleMonsterSpawner(stateB, boatB, 0);
  const resB = stepFor(stateB, boatB, 8.0, { throttle: 0, steer: 0, boost: false, brace: true }, undefined, 0, () => 0.01);
  const hitB = resB.events.find((e) => e.type === 'fish_hit_boat');
  assert.ok(hitB && hitB.type === 'fish_hit_boat');
  assert.equal(hitB.damage, Math.round(COMBAT_CONFIG.bossMouthMeteorDamage * COMBAT_CONFIG.braceDamageMultiplier));
});

test('drift builds mini-boost on release and high-speed ram deals heavy boss damage', () => {
  const boat = createInitialBoatState();
  const inputRun = { throttle: 1, steer: 0, boost: true, brace: false };
  for (let i = 0; i < 180; i++) stepBoatPhysics(boat, inputRun, i / 60, 1 / 60, SEA_PRESETS.calm);
  assert.ok(boat.speed > 10);

  // Drift for 0.8s then release steering
  for (let i = 0; i < 48; i++) stepBoatPhysics(boat, { throttle: 1, steer: 1, boost: true, brace: false }, (180 + i) / 60, 1 / 60, SEA_PRESETS.calm);
  assert.equal(boat.drifting, true);
  assert.ok(boat.driftCharge > 0.35);
  stepBoatPhysics(boat, { throttle: 1, steer: 0, boost: false, brace: false }, 229 / 60, 1 / 60, SEA_PRESETS.calm);
  assert.ok(boat.driftBoostTimer > 0, 'drift release should activate mini-boost');

  // Ram boss above 24 kt
  const state = createInitialCombatState();
  toggleMonsterSpawner(state, boat, 0);
  state.phase = 'active';
  state.emergeFactor = 1;
  state.monsterX = boat.x - Math.sin(boat.heading) * 6;
  state.monsterZ = boat.z - Math.cos(boat.heading) * 6;
  boat.speed = 14.0; // ~27.2 kt
  const hpBefore = state.monsterHp;
  const evs = stepCombat(state, boat, 10, 1 / 60, 1, 1);
  assert.ok(evs.some((e) => e.type === 'ram_hit'));
  assert.equal(state.monsterHp, hpBefore - COMBAT_CONFIG.ramDamageBase);
});

test('Fenn repair heals 30 HP after holding 4s and enters 45s cooldown', () => {
  const boat = createInitialBoatState();
  const state = createInitialCombatState();
  state.boatHp = 40;

  // Hold for 3.9s -> not healed yet
  const r1 = stepFor(state, boat, 3.85, undefined, { repairHeld: true, bowChargeHeld: false });
  assert.equal(state.boatHp, 40);
  // Finish holding to 4s
  const r2 = stepFor(state, boat, 0.3, undefined, { repairHeld: true, bowChargeHeld: false }, r1.t);
  assert.ok(r2.events.some((e) => e.type === 'repair_complete'));
  assert.equal(state.boatHp, 70);
  assert.ok(state.repairCooldown > 44);
});

test('Resolve bell powers: 25 clears nearby meteors, 100 triggers freeze-frame and silence-beat blast', () => {
  const boat = createInitialBoatState();
  const state = createInitialCombatState();
  toggleMonsterSpawner(state, boat, 0);
  state.phase = 'active';
  state.emergeFactor = 1;

  // Small bell at 25 Resolve
  state.resolve = 30;
  state.meteors[0].active = true;
  state.meteors[0].x = boat.x + 10;
  state.meteors[0].z = boat.z - 5;
  assert.equal(triggerBellOrHorn(state, boat), 'small');
  assert.equal(state.meteors[0].active, false);
  assert.equal(state.resolve, 5);

  // Full bell at 100 Resolve
  state.resolve = 100;
  const hpBefore = state.monsterHp;
  assert.equal(triggerBellOrHorn(state, boat), 'full');
  assert.equal(state.resolve, 0);
  assert.ok(state.hitStopTimer >= 0.39);
  assert.ok(state.bellPendingImpactTimer > 0.35);

  const res = stepFor(state, boat, 1.2);
  assert.ok(res.events.some((e) => e.type === 'resolve_bell_impact'));
  assert.equal(state.monsterHp, hpBefore - COMBAT_CONFIG.resolveFullDamage);
});

test('Hoarfather escalates across 3 phases, 3 harpoons free him, and Bran perk speeds reload', () => {
  const boat = createInitialBoatState();
  const state = createInitialCombatState();
  applyProgressionToCombat(state, { maxHp: 125, reloadMul: 0.8, damageMul: 1.0 });
  assert.equal(state.boatMaxHp, 125);
  assert.ok(Math.abs(state.bow.duration - COMBAT_CONFIG.bowReloadSec * 0.8) < 0.01);

  toggleMonsterSpawner(state, boat, 0);
  state.phase = 'active';
  state.emergeFactor = 1;
  state.monsterHp = 118;
  state.throwCooldown = 20;
  // Let monster settle onto wave height before firing
  stepFor(state, boat, 0.1);

  // Hit past 115 -> Phase 2 (The Hunter)
  let hc = getMonsterHitCenter(state);
  fireBowChaser(state, boat, hc.x, hc.y, hc.z + 2, hc.x, hc.y, hc.z, 0);
  const evP2 = stepFor(state, boat, 0.25).events;
  assert.equal(state.bossStage, 2);
  assert.ok(evP2.some((e) => e.type === 'boss_phase_change'));

  // Hit past 55 -> Phase 3 (The Grief) + closing frost ring
  state.monsterHp = 58;
  state.bow.remaining = 0;
  state.hitStopTimer = 0;
  hc = getMonsterHitCenter(state);
  fireBowChaser(state, boat, hc.x, hc.y, hc.z + 2, hc.x, hc.y, hc.z, 0);
  stepFor(state, boat, 0.25);
  assert.equal(state.bossStage, 3);
  assert.equal(state.frostRingActive, true);

  // 3 Phase-3 hits shatter 3 harpoons and free him (bossFreed = true)
  let sawFreed = false;
  for (let hit = 0; hit < 3; hit++) {
    state.bow.remaining = 0;
    state.hitStopTimer = 0;
    state.monsterHp = 100;
    hc = getMonsterHitCenter(state);
    fireBowChaser(state, boat, hc.x, hc.y, hc.z + 2, hc.x, hc.y, hc.z, 0);
    const evs = stepFor(state, boat, 0.25).events;
    if (evs.some((e) => e.type === 'boss_freed')) sawFreed = true;
  }
  assert.equal(state.harpoonHits, 3);
  assert.equal(state.bossFreed, true);
  assert.equal(sawFreed, true);
});
