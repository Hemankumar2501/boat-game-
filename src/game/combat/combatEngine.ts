import type { BoatState, CombatHudSnapshot, FishAttackPattern, MonsterPhase } from '../types';
import { sampleWaveHeight } from '../waves';
import { COMBAT_CONFIG } from './combatConfig';

export type ReloadSlotId = 'bow' | 'port' | 'starboard';
export type ProjectileKind = 'bow' | 'charged' | 'broadside';

export interface ReloadSlot {
  duration: number;
  remaining: number; // 0 when ready
  perfectAttempted: boolean;
  perfectFlashTimer: number;
  jamFlashTimer: number;
}

export interface MeteorProjectile {
  id: number;
  active: boolean;
  pattern: FishAttackPattern;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  x: number;
  y: number;
  z: number;
  elapsed: number;
  flightTime: number;
  arcHeight: number;
  spinAngle: number;
  nearWarned: boolean;
  closestBoatDist: number;
}

export interface PlayerProjectile {
  id: number;
  active: boolean;
  kind: ProjectileKind;
  damage: number;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  distTraveled: number;
}

export type CombatEvent =
  | { type: 'monster_spawn'; x: number; y: number; z: number }
  | { type: 'monster_despawn'; x: number; y: number; z: number }
  | { type: 'monster_windup'; x: number; y: number; z: number; pattern: FishAttackPattern }
  | { type: 'monster_throw'; x: number; y: number; z: number; pattern: FishAttackPattern }
  | { type: 'fish_near'; x: number; y: number; z: number; eta: number }
  | { type: 'fish_hit_boat'; x: number; y: number; z: number; damage: number; boatHp: number; braced: boolean }
  | { type: 'fish_dodged'; x: number; y: number; z: number; closestDist: number; perfect: boolean; resolveGain: number }
  | { type: 'fish_splash'; x: number; y: number; z: number }
  | { type: 'cannon_fire'; x: number; y: number; z: number; dx: number; dy: number; dz: number; kind: ProjectileKind }
  | { type: 'broadside_fire'; side: 'port' | 'starboard'; x: number; y: number; z: number }
  | { type: 'perfect_reload'; slot: ReloadSlotId; cutSec: number }
  | { type: 'reload_jammed'; slot: ReloadSlotId }
  | { type: 'reload_complete'; slot: ReloadSlotId }
  | { type: 'monster_hit'; x: number; y: number; z: number; hpLeft: number; damage: number; heavy: boolean; weakpoint: boolean }
  | { type: 'shot_miss_splash'; x: number; y: number; z: number }
  | { type: 'ram_hit'; x: number; y: number; z: number; damage: number; hpLeft: number }
  | { type: 'drift_boost'; x: number; y: number; z: number; strength: number }
  | { type: 'repair_start' }
  | { type: 'repair_complete'; amount: number; boatHp: number }
  | { type: 'resolve_bell_small'; x: number; y: number; z: number; clearedMeteors: number }
  | { type: 'resolve_bell_full'; x: number; y: number; z: number; damage: number; hpLeft: number }
  | { type: 'resolve_bell_impact'; x: number; y: number; z: number }
  | { type: 'boss_phase_change'; stage: 2 | 3; label: string; x: number; y: number; z: number }
  | { type: 'boss_dive_start'; x: number; y: number; z: number; targetX: number; targetZ: number }
  | { type: 'boss_surface'; x: number; y: number; z: number }
  | { type: 'harpoon_shatter'; hitCount: number; x: number; y: number; z: number }
  | { type: 'boss_freed'; x: number; y: number; z: number }
  | { type: 'monster_killed'; x: number; y: number; z: number }
  | { type: 'boat_sunk'; x: number; y: number; z: number };

export interface Phase1CombatHud {
  bowReloadRemaining: number;
  bowReloadDuration: number;
  bowPerfectStart: number;
  bowPerfectEnd: number;
  bowPerfectAttempted: boolean;
  bowChargeRatio: number; // 0..1 while holding F/LMB
  portReloadRemaining: number;
  portReloadDuration: number;
  portPerfectAttempted: boolean;
  starboardReloadRemaining: number;
  starboardReloadDuration: number;
  starboardPerfectAttempted: boolean;
  resolve: number;
  resolveMax: number;
  repairHolding: boolean;
  repairHoldProgress: number; // 0..1 over 4s
  repairCooldownRemaining: number;
  repairCooldownDuration: number;
  bracing: boolean;
  drifting: boolean;
  driftCharge: number;
  driftBoostActive: boolean;
  perfectDodgeCount: number;
  bellOverlayTimer: number; // >0 shows brush attack card + speed lines
  bellOverlayTitle: string;
  bellOverlaySub: string;
  bellSilenceBeat: boolean;
  lensBeadsAlpha: number;
  hitStopActive: boolean;
  // Phase 3: three-phase Hoarfather state
  bossStage: 1 | 2 | 3;
  bossStageLabel: string;
  bossDiving: boolean;
  harpoonHits: number;
  frostRingActive: boolean;
  frostRingRadius: number;
}

export interface CombatState {
  phase: MonsterPhase;
  phaseTimer: number;
  monsterX: number;
  monsterY: number;
  monsterZ: number;
  monsterHeading: number;
  orbitAngle: number;
  orbitDir: number;
  orbitDirTimer: number;
  monsterHp: number;
  monsterMaxHp: number;
  emergeFactor: number;

  // Attack cadence & movement prediction
  throwCooldown: number;
  windupTimer: number;
  windupPattern: FishAttackPattern;
  lastPattern: FishAttackPattern | null;
  repeatCount: number;
  attackCount: number;
  throwAnimTimer: number;
  roarTimer: number;
  hitFlashTimer: number;
  staggerTimer: number;
  deathRoll: number;
  trackedVelX: number;
  trackedVelZ: number;
  trackedYawRate: number;
  flankSide: number;

  // Player hull & defense
  boatHp: number;
  boatMaxHp: number;
  boatSunk: boolean;
  hitVignetteTimer: number;
  screenShake: number;
  dodgedCount: number;
  perfectDodgeCount: number;
  hitsTakenCount: number;
  killsCount: number;
  ramCooldown: number;

  // Phase 1 gunnery slots
  bow: ReloadSlot;
  port: ReloadSlot;
  starboard: ReloadSlot;
  bowChargeTimer: number;
  bowCharging: boolean;
  cannonRecoil: number;
  portRecoil: number;
  starboardRecoil: number;

  // Resolve & Bell Power
  resolve: number;
  bellOverlayTimer: number;
  bellOverlayTitle: string;
  bellOverlaySub: string;
  bellPendingImpactTimer: number;
  bellImpactTargetX: number;
  bellImpactTargetY: number;
  bellImpactTargetZ: number;

  // Fenn's repair (hold T for 4s -> +30 HP, 45s cooldown)
  repairHolding: boolean;
  repairHoldTimer: number;
  repairCooldown: number;

  // Juice / time scaling
  hitStopTimer: number;
  slowMoTimer: number;
  lensBeadsTimer: number;
  wasDrifting: boolean;

  // Pools
  meteors: MeteorProjectile[];
  shots: PlayerProjectile[];
  nextId: number;

  // UI callout banner
  calloutText: string;
  calloutTone: 'neutral' | 'good' | 'danger' | 'warn';
  calloutTimer: number;
  calloutDuration: number;

  // Exact world-space mouth coordinates from Ice Creature GLB
  mouthWorldPos: { x: number; y: number; z: number } | null;

  // Phase 3: Three-phase Hoarfather progression & crew/upgrade scaling
  bossStage: 1 | 2 | 3;
  bossDiveTimer: number;
  bossDiveCooldown: number;
  diveTargetX: number;
  diveTargetZ: number;
  frostRingActive: boolean;
  frostRingCenterX: number;
  frostRingCenterZ: number;
  frostRingRadius: number;
  harpoonHits: number;
  bossFreed: boolean;
  reloadMul: number;
  damageMul: number;

  events: CombatEvent[];
}

export const ATTACK_PATTERN_LABELS: Record<FishAttackPattern, string> = {
  direct: 'Direct Arc',
  lead: 'Predictive Lead',
  flank_cross: 'Flank Cross',
  skim_fast: 'Skim Volley',
};

function createReloadSlot(duration: number): ReloadSlot {
  return {
    duration,
    remaining: 0,
    perfectAttempted: false,
    perfectFlashTimer: 0,
    jamFlashTimer: 0,
  };
}

function createMeteorSlot(): MeteorProjectile {
  return {
    id: 0,
    active: false,
    pattern: 'direct',
    startX: 0,
    startY: 0,
    startZ: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    x: 0,
    y: -100,
    z: 0,
    elapsed: 0,
    flightTime: 2.3,
    arcHeight: 12,
    spinAngle: 0,
    nearWarned: false,
    closestBoatDist: 999,
  };
}

function createShotSlot(): PlayerProjectile {
  return {
    id: 0,
    active: false,
    kind: 'bow',
    damage: COMBAT_CONFIG.bowBaseDamage,
    x: 0,
    y: -100,
    z: 0,
    prevX: 0,
    prevY: -100,
    prevZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    gravity: COMBAT_CONFIG.bowGravity,
    distTraveled: 0,
  };
}

export function createInitialCombatState(): CombatState {
  return {
    phase: 'inactive',
    phaseTimer: 0,
    monsterX: 0,
    monsterY: -18,
    monsterZ: -48,
    monsterHeading: 0,
    orbitAngle: 0.18,
    orbitDir: 1,
    orbitDirTimer: 7.0,
    monsterHp: COMBAT_CONFIG.bossMaxHp,
    monsterMaxHp: COMBAT_CONFIG.bossMaxHp,
    emergeFactor: 0,

    throwCooldown: COMBAT_CONFIG.bossFirstMeteorDelay,
    windupTimer: 0,
    windupPattern: 'direct',
    lastPattern: null,
    repeatCount: 0,
    attackCount: 0,
    throwAnimTimer: 0,
    roarTimer: 0,
    hitFlashTimer: 0,
    staggerTimer: 0,
    deathRoll: 0,
    trackedVelX: 0,
    trackedVelZ: 0,
    trackedYawRate: 0,
    flankSide: 1,

    boatHp: COMBAT_CONFIG.boatMaxHp,
    boatMaxHp: COMBAT_CONFIG.boatMaxHp,
    boatSunk: false,
    hitVignetteTimer: 0,
    screenShake: 0,
    dodgedCount: 0,
    perfectDodgeCount: 0,
    hitsTakenCount: 0,
    killsCount: 0,
    ramCooldown: 0,

    bow: createReloadSlot(COMBAT_CONFIG.bowReloadSec),
    port: createReloadSlot(COMBAT_CONFIG.broadsideReloadSec),
    starboard: createReloadSlot(COMBAT_CONFIG.broadsideReloadSec),
    bowChargeTimer: 0,
    bowCharging: false,
    cannonRecoil: 0,
    portRecoil: 0,
    starboardRecoil: 0,

    resolve: 0,
    bellOverlayTimer: 0,
    bellOverlayTitle: '',
    bellOverlaySub: '',
    bellPendingImpactTimer: 0,
    bellImpactTargetX: 0,
    bellImpactTargetY: 0,
    bellImpactTargetZ: 0,

    repairHolding: false,
    repairHoldTimer: 0,
    repairCooldown: 0,

    hitStopTimer: 0,
    slowMoTimer: 0,
    lensBeadsTimer: 0,
    wasDrifting: false,

    meteors: Array.from({ length: COMBAT_CONFIG.maxActiveMeteors }, createMeteorSlot),
    shots: Array.from({ length: COMBAT_CONFIG.maxActivePlayerProjectiles }, createShotSlot),
    nextId: 1,

    calloutText: '',
    calloutTone: 'neutral',
    calloutTimer: 0,
    calloutDuration: 2.0,
    mouthWorldPos: null,
    bossStage: 1,
    bossDiveTimer: 0,
    bossDiveCooldown: 12.0,
    diveTargetX: 0,
    diveTargetZ: -48,
    frostRingActive: false,
    frostRingCenterX: 0,
    frostRingCenterZ: -48,
    frostRingRadius: 68,
    harpoonHits: 0,
    bossFreed: false,
    reloadMul: 1.0,
    damageMul: 1.0,
    events: [],
  };
}

export function applyProgressionToCombat(
  state: CombatState,
  opts: { maxHp: number; reloadMul: number; damageMul: number },
): void {
  const prevMax = state.boatMaxHp;
  state.boatMaxHp = Math.max(100, opts.maxHp);
  if (state.boatMaxHp > prevMax) {
    state.boatHp = Math.min(state.boatMaxHp, state.boatHp + (state.boatMaxHp - prevMax));
  } else {
    state.boatHp = Math.min(state.boatMaxHp, state.boatHp);
  }
  state.reloadMul = Math.max(0.5, Math.min(1.0, opts.reloadMul));
  state.damageMul = Math.max(1.0, opts.damageMul);
  state.bow.duration = COMBAT_CONFIG.bowReloadSec * state.reloadMul;
  state.port.duration = COMBAT_CONFIG.broadsideReloadSec * state.reloadMul;
  state.starboard.duration = COMBAT_CONFIG.broadsideReloadSec * state.reloadMul;
}

export const BOSS_STAGE_LABELS: Record<1 | 2 | 3, string> = {
  1: 'I · The Sleeper',
  2: 'II · The Hunter',
  3: 'III · The Grief',
};

function setCallout(
  state: CombatState,
  text: string,
  tone: 'neutral' | 'good' | 'danger' | 'warn',
  duration = 1.8,
): void {
  state.calloutText = text;
  state.calloutTone = tone;
  state.calloutTimer = duration;
  state.calloutDuration = duration;
}

function addResolve(state: CombatState, amount: number): void {
  state.resolve = Math.max(0, Math.min(COMBAT_CONFIG.resolveMax, state.resolve + amount));
}

export function resetCombatState(state: CombatState, preserveKills = true): void {
  const kills = preserveKills ? state.killsCount : 0;
  const maxHp = state.boatMaxHp;
  const reloadMul = state.reloadMul;
  const damageMul = state.damageMul;
  const fresh = createInitialCombatState();
  fresh.killsCount = kills;
  Object.assign(state, fresh);
  applyProgressionToCombat(state, { maxHp, reloadMul, damageMul });
}

export function repairBoat(state: CombatState): void {
  state.boatHp = COMBAT_CONFIG.boatMaxHp;
  state.boatSunk = false;
  state.hitVignetteTimer = 0;
  state.bow.remaining = 0;
  state.bow.perfectAttempted = false;
  state.port.remaining = 0;
  state.port.perfectAttempted = false;
  state.starboard.remaining = 0;
  state.starboard.perfectAttempted = false;
  state.repairCooldown = 0;
  state.repairHoldTimer = 0;
  state.repairHolding = false;
  for (const m of state.meteors) {
    m.active = false;
    m.y = -100;
  }
  state.windupTimer = 0;
  if (state.phase === 'active') {
    state.throwCooldown = 3.0;
  }
  setCallout(state, 'Hull Repaired · Ready', 'good', 1.8);
}

export function toggleMonsterSpawner(
  state: CombatState,
  boat: BoatState,
  time: number,
  ampScale = 1.0,
  speedScale = 1.0,
): 'spawned' | 'dismissed' {
  if (state.phase === 'spawning' || state.phase === 'active') {
    state.phase = 'despawning';
    state.phaseTimer = COMBAT_CONFIG.bossDespawnDuration;
    state.windupTimer = 0;
    state.throwAnimTimer = 0;
    state.events.push({
      type: 'monster_despawn',
      x: state.monsterX,
      y: state.monsterY,
      z: state.monsterZ,
    });
    setCallout(state, 'Ice Creature Retreating', 'neutral', 2.0);
    return 'dismissed';
  }

  const spawnDist = COMBAT_CONFIG.bossPreferredRange + 4.0;
  const sideBias = (Math.random() > 0.5 ? 1 : -1) * 0.2;
  const angle = boat.heading + sideBias;
  const mx = boat.x - Math.sin(angle) * spawnDist;
  const mz = boat.z - Math.cos(angle) * spawnDist;
  const waveY = sampleWaveHeight(mx, mz, time, ampScale, speedScale);

  state.phase = 'spawning';
  state.phaseTimer = COMBAT_CONFIG.bossSpawnDuration;
  state.monsterX = mx;
  state.monsterZ = mz;
  state.monsterY = waveY - 12.0;
  state.monsterHeading = Math.atan2(boat.x - mx, boat.z - mz);
  state.orbitAngle = sideBias;
  state.orbitDir = sideBias >= 0 ? -1 : 1;
  state.orbitDirTimer = 6.5;
  state.monsterHp = COMBAT_CONFIG.bossMaxHp;
  state.monsterMaxHp = COMBAT_CONFIG.bossMaxHp;
  state.bossStage = 1;
  state.bossDiveTimer = 0;
  state.bossDiveCooldown = 12.0;
  state.frostRingActive = false;
  state.frostRingRadius = 68;
  state.harpoonHits = 0;
  state.bossFreed = false;
  state.emergeFactor = 0;
  state.throwCooldown = COMBAT_CONFIG.bossFirstMeteorDelay;
  state.windupTimer = 0;
  state.throwAnimTimer = 0;
  state.roarTimer = 1.4;
  state.hitFlashTimer = 0;
  state.staggerTimer = 0;
  state.deathRoll = 0;
  state.attackCount = 0;
  state.lastPattern = null;
  state.repeatCount = 0;
  state.trackedVelX = -Math.sin(boat.heading) * boat.speed;
  state.trackedVelZ = -Math.cos(boat.heading) * boat.speed;
  state.trackedYawRate = boat.yawRate;

  if (state.boatSunk) {
    state.boatHp = COMBAT_CONFIG.boatMaxHp;
    state.boatSunk = false;
  }

  for (const m of state.meteors) {
    m.active = false;
    m.y = -100;
  }

  state.events.push({ type: 'monster_spawn', x: mx, y: waveY, z: mz });
  setCallout(state, 'Ice Creature Appeared!', 'warn', 2.2);
  return 'spawned';
}

export function getMonsterHitCenter(state: CombatState): { x: number; y: number; z: number } {
  return {
    x: state.monsterX,
    y: state.monsterY + state.emergeFactor * COMBAT_CONFIG.bossCenterHeight,
    z: state.monsterZ,
  };
}

/**
 * Returns reload elapsed ratio [0..1] for a given slot (1 when ready).
 */
export function getReloadProgress(slot: ReloadSlot): number {
  if (slot.remaining <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - slot.remaining / Math.max(0.01, slot.duration)));
}

/**
 * Active reload attempt when pressing a weapon button during reload.
 * Inside [0.62, 0.84]: cuts remaining reload by 40% and awards +12 Resolve.
 * Outside window: adds +0.5 s jam penalty (once per reload cycle).
 */
export function attemptPerfectReload(state: CombatState, slotId: ReloadSlotId): 'perfect' | 'jammed' | 'ignored' {
  const slot = state[slotId];
  if (slot.remaining <= 0 || slot.perfectAttempted) return 'ignored';

  slot.perfectAttempted = true;
  const progress = getReloadProgress(slot);
  if (
    progress >= COMBAT_CONFIG.perfectReloadWindowStart &&
    progress <= COMBAT_CONFIG.perfectReloadWindowEnd
  ) {
    const cut = slot.remaining * COMBAT_CONFIG.perfectReloadCutFraction;
    slot.remaining = Math.max(0.05, slot.remaining - cut);
    slot.perfectFlashTimer = 0.55;
    addResolve(state, COMBAT_CONFIG.resolvePerfectReloadGain);
    state.events.push({ type: 'perfect_reload', slot: slotId, cutSec: cut });
    setCallout(state, `Perfect Reload! +${COMBAT_CONFIG.resolvePerfectReloadGain} Resolve`, 'good', 1.4);
    return 'perfect';
  }

  slot.remaining += COMBAT_CONFIG.perfectReloadMissPenaltySec;
  slot.jamFlashTimer = 0.5;
  state.events.push({ type: 'reload_jammed', slot: slotId });
  setCallout(state, `Jammed +${COMBAT_CONFIG.perfectReloadMissPenaltySec}s`, 'warn', 1.1);
  return 'jammed';
}

function getSlotProjectile(state: CombatState): PlayerProjectile | undefined {
  return state.shots.find((s) => !s.active);
}

function startReload(slot: ReloadSlot): void {
  slot.remaining = slot.duration;
  slot.perfectAttempted = false;
}

/**
 * Fires the bow chaser (F or Left-Click). If still reloading, triggers active perfect-reload attempt!
 */
export function fireBowChaser(
  state: CombatState,
  boat: BoatState,
  muzzleX: number,
  muzzleY: number,
  muzzleZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  chargeSec = 0,
): 'fired' | 'perfect' | 'jammed' | 'ignored' {
  if (state.boatSunk) return 'ignored';
  if (state.phase !== 'spawning' && state.phase !== 'active') return 'ignored';

  if (state.bow.remaining > 0) {
    return attemptPerfectReload(state, 'bow');
  }

  const slot = getSlotProjectile(state);
  if (!slot) return 'ignored';

  const dx = targetX - muzzleX;
  const dy = targetY - muzzleY;
  const dz = targetZ - muzzleZ;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.001) return 'ignored';

  const clampedCharge = Math.max(0, Math.min(COMBAT_CONFIG.bowChargedMaxTime, chargeSec));
  const isCharged = clampedCharge >= COMBAT_CONFIG.bowChargedMinTime;
  const chargeRatio = clampedCharge / COMBAT_CONFIG.bowChargedMaxTime;
  const damage = Math.round(
    COMBAT_CONFIG.bowBaseDamage *
      state.damageMul *
      (isCharged ? 1 + chargeRatio * (COMBAT_CONFIG.bowChargedDamageMul - 1) : 1),
  );

  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;
  const speed = COMBAT_CONFIG.bowSpeed * (isCharged ? 1.1 : 1.0);

  slot.id = state.nextId++;
  slot.active = true;
  slot.kind = isCharged ? 'charged' : 'bow';
  slot.damage = damage;
  slot.x = muzzleX;
  slot.y = muzzleY;
  slot.z = muzzleZ;
  slot.prevX = muzzleX;
  slot.prevY = muzzleY;
  slot.prevZ = muzzleZ;
  slot.vx = ndx * speed;
  slot.vy = ndy * speed;
  slot.vz = ndz * speed;
  slot.gravity = COMBAT_CONFIG.bowGravity;
  slot.distTraveled = 0;

  startReload(state.bow);
  state.bowChargeTimer = 0;
  state.bowCharging = false;
  state.cannonRecoil = isCharged ? 1.25 : 1.0;
  state.screenShake = Math.max(state.screenShake, isCharged ? 0.58 : 0.34);
  boat.pitchVel += isCharged ? COMBAT_CONFIG.bowRecoilPitch : COMBAT_CONFIG.bowRecoilPitch * 0.45;

  state.events.push({
    type: 'cannon_fire',
    x: muzzleX,
    y: muzzleY,
    z: muzzleZ,
    dx: ndx,
    dy: ndy,
    dz: ndz,
    kind: slot.kind,
  });
  return 'fired';
}

/**
 * Fires a 3-ball broadside volley (Q port / E starboard), 6s reload per side.
 * Pressing while reloading attempts a perfect reload!
 */
export function fireBroadside(
  state: CombatState,
  boat: BoatState,
  side: 'port' | 'starboard',
): 'fired' | 'perfect' | 'jammed' | 'ignored' {
  if (state.boatSunk) return 'ignored';
  const reloadSlot = side === 'port' ? state.port : state.starboard;
  if (reloadSlot.remaining > 0) {
    return attemptPerfectReload(state, side);
  }

  const sign = side === 'port' ? -1 : 1; // right vector = +1 starboard, -1 port
  const rightX = Math.cos(boat.heading);
  const rightZ = -Math.sin(boat.heading);
  const fwdX = -Math.sin(boat.heading);
  const fwdZ = -Math.cos(boat.heading);
  const dirBaseX = rightX * sign;
  const dirBaseZ = rightZ * sign;

  // Smart slight elevation toward boss if boss is on this broadside
  let elev = 0.085;
  if (state.phase === 'active' || state.phase === 'spawning') {
    const toMX = state.monsterX - boat.x;
    const toMZ = state.monsterZ - boat.z;
    const dist = Math.hypot(toMX, toMZ);
    const sideDot = (toMX * dirBaseX + toMZ * dirBaseZ) / Math.max(0.1, dist);
    if (sideDot > 0.3 && dist > 8) {
      const tFlight = dist / COMBAT_CONFIG.broadsideSpeed;
      const targetY = state.monsterY + COMBAT_CONFIG.bossCenterHeight * 0.75;
      const dy = targetY - (boat.y + 1.8) + 0.5 * COMBAT_CONFIG.broadsideGravity * tFlight * tFlight;
      elev = Math.max(-0.08, Math.min(0.45, dy / Math.max(4, dist)));
    }
  }

  const count = COMBAT_CONFIG.broadsideBallsPerVolley;
  const spreadRad = (COMBAT_CONFIG.broadsideSpreadDeg * Math.PI) / 180;
  let firedAny = false;

  for (let i = 0; i < count; i++) {
    const slot = getSlotProjectile(state);
    if (!slot) break;
    const frac = i - (count - 1) / 2; // -1, 0, +1 (0 if count is 1)
    const along = frac * 2.4;
    const yawOff = frac * spreadRad;
    const c = Math.cos(yawOff);
    const s = Math.sin(yawOff);
    const dx = dirBaseX * c - dirBaseZ * s;
    const dz = dirBaseX * s + dirBaseZ * c;
    const normLen = Math.hypot(dx, elev, dz);

    slot.id = state.nextId++;
    slot.active = true;
    slot.kind = 'broadside';
    slot.damage = Math.round(COMBAT_CONFIG.broadsideDamagePerBall * state.damageMul);
    slot.x = boat.x + dirBaseX * 2.1 + fwdX * along;
    slot.y = boat.y + 1.85;
    slot.z = boat.z + dirBaseZ * 2.1 + fwdZ * along;
    slot.prevX = slot.x;
    slot.prevY = slot.y;
    slot.prevZ = slot.z;
    slot.vx = (dx / normLen) * COMBAT_CONFIG.broadsideSpeed;
    slot.vy = (elev / normLen) * COMBAT_CONFIG.broadsideSpeed;
    slot.vz = (dz / normLen) * COMBAT_CONFIG.broadsideSpeed;
    slot.gravity = COMBAT_CONFIG.broadsideGravity;
    slot.distTraveled = 0;
    firedAny = true;
  }

  if (!firedAny) return 'ignored';

  startReload(reloadSlot);
  if (side === 'port') state.portRecoil = 1.0;
  else state.starboardRecoil = 1.0;

  // Visceral broadside recoil roll (port fire heels starboard, starboard fire heels port)
  boat.rollVel += sign * COMBAT_CONFIG.broadsideRecoilRoll;
  state.screenShake = Math.max(state.screenShake, 0.48);

  state.events.push({
    type: 'broadside_fire',
    side,
    x: boat.x + dirBaseX * 2.2,
    y: boat.y + 1.85,
    z: boat.z + dirBaseZ * 2.2,
  });
  return 'fired';
}

/**
 * Rings the equipped bell power (Frost Bell):
 * - At 100 Resolve: full named attack ("SHATTERTIDE") with 0.4s freeze-frame, silence beat, massive hit!
 * - At 25..99 Resolve: small Frost Bell pulse clearing nearby meteors.
 * Returns 'full' | 'small' | 'horn' so caller knows whether to play classic horn!
 */
export function triggerBellOrHorn(state: CombatState, boat: BoatState): 'full' | 'small' | 'horn' {
  if (state.boatSunk) return 'horn';
  const fightActive = state.phase === 'active' || state.phase === 'spawning';
  if (!fightActive || state.resolve < COMBAT_CONFIG.resolveSmallCost) {
    return 'horn';
  }

  if (state.resolve >= COMBAT_CONFIG.resolveMax) {
    state.resolve = 0;
    state.hitStopTimer = COMBAT_CONFIG.resolveFullFreezeFrameSec;
    state.bellOverlayTimer = COMBAT_CONFIG.resolveFullOverlaySec;
    state.bellOverlayTitle = 'SHATTERTIDE';
    state.bellOverlaySub = 'FROST BELL · FULL TOLL';
    state.bellPendingImpactTimer = COMBAT_CONFIG.resolveSilenceBeatSec;
    state.bellImpactTargetX = state.monsterX;
    state.bellImpactTargetY = state.monsterY + COMBAT_CONFIG.bossCenterHeight;
    state.bellImpactTargetZ = state.monsterZ;
    // Clear incoming meteors safely during full-power bell toll
    for (const m of state.meteors) {
      if (m.active) {
        state.events.push({ type: 'fish_splash', x: m.x, y: m.targetY, z: m.z });
        m.active = false;
        m.y = -100;
      }
    }
    state.events.push({
      type: 'resolve_bell_full',
      x: boat.x,
      y: boat.y + 3.0,
      z: boat.z,
      damage: COMBAT_CONFIG.resolveFullDamage,
      hpLeft: Math.max(0, state.monsterHp - COMBAT_CONFIG.resolveFullDamage),
    });
    return 'full';
  }

  // Small bell pulse (25 Resolve): shatters nearby incoming meteors
  state.resolve = Math.max(0, state.resolve - COMBAT_CONFIG.resolveSmallCost);
  let cleared = 0;
  for (const m of state.meteors) {
    if (!m.active) continue;
    const d = Math.hypot(m.x - boat.x, m.z - boat.z);
    if (d <= COMBAT_CONFIG.resolveSmallMeteorClearRadius) {
      state.events.push({ type: 'fish_splash', x: m.x, y: m.y, z: m.z });
      m.active = false;
      m.y = -100;
      cleared++;
    }
  }
  state.screenShake = Math.max(state.screenShake, 0.4);
  state.events.push({
    type: 'resolve_bell_small',
    x: boat.x,
    y: boat.y + 2.0,
    z: boat.z,
    clearedMeteors: cleared,
  });
  setCallout(state, cleared > 0 ? `Bell Chime! Shattered ${cleared}` : 'Frost Bell Chime!', 'good', 1.4);
  return 'small';
}

function applyBossDamage(
  state: CombatState,
  damage: number,
  hitX: number,
  hitY: number,
  hitZ: number,
  heavy: boolean,
  weakpoint: boolean,
): void {
  state.monsterHp = Math.max(0, state.monsterHp - damage);
  state.hitFlashTimer = heavy ? 0.46 : 0.28;
  state.staggerTimer = weakpoint ? 1.5 : heavy ? 0.95 : 0.22;
  state.screenShake = Math.max(state.screenShake, heavy ? 0.72 : 0.3);
  if (heavy) {
    state.hitStopTimer = Math.max(state.hitStopTimer, COMBAT_CONFIG.hitStopHeavySec);
  } else {
    state.hitStopTimer = Math.max(state.hitStopTimer, COMBAT_CONFIG.hitStopNormalSec);
  }

  state.events.push({
    type: 'monster_hit',
    x: hitX,
    y: hitY,
    z: hitZ,
    hpLeft: state.monsterHp,
    damage,
    heavy,
    weakpoint,
  });

  // Phase 3: Harpoon shatter mechanic frees the Hoarfather peacefully!
  if (state.bossStage === 3 && state.phase === 'active' && damage >= 6) {
    state.harpoonHits = Math.min(3, state.harpoonHits + 1);
    state.events.push({ type: 'harpoon_shatter', hitCount: state.harpoonHits, x: hitX, y: hitY, z: hitZ });
    if (state.harpoonHits >= 3) {
      state.monsterHp = 0;
      state.bossFreed = true;
      state.phase = 'despawning';
      state.phaseTimer = 2.6;
      state.windupTimer = 0;
      state.frostRingActive = false;
      state.killsCount++;
      for (const m of state.meteors) {
        if (m.active) {
          m.active = false;
          m.y = -100;
        }
      }
      state.events.push({ type: 'boss_freed', x: state.monsterX, y: state.monsterY + 5.8, z: state.monsterZ });
      setCallout(state, 'Last Harpoon Shattered — Freed!', 'good', 3.4);
      return;
    }
    setCallout(state, `Harpoon Shattered! (${state.harpoonHits}/3)`, 'good', 1.8);
  }

  // Automatic 3-phase escalation thresholds
  if (state.bossStage === 1 && state.monsterHp > 0 && state.monsterHp <= 115) {
    state.bossStage = 2;
    state.bossDiveCooldown = 2.5;
    state.events.push({
      type: 'boss_phase_change',
      stage: 2,
      label: BOSS_STAGE_LABELS[2],
      x: state.monsterX,
      y: state.monsterY + 5.0,
      z: state.monsterZ,
    });
    setCallout(state, 'PHASE II · THE HUNTER', 'warn', 2.4);
  } else if (state.bossStage === 2 && state.monsterHp > 0 && state.monsterHp <= 55) {
    state.bossStage = 3;
    state.bossDiveTimer = 0;
    state.frostRingActive = true;
    state.frostRingCenterX = state.monsterX;
    state.frostRingCenterZ = state.monsterZ;
    state.frostRingRadius = 64;
    state.events.push({
      type: 'boss_phase_change',
      stage: 3,
      label: BOSS_STAGE_LABELS[3],
      x: state.monsterX,
      y: state.monsterY + 5.0,
      z: state.monsterZ,
    });
    setCallout(state, 'PHASE III · HIT 3 HARPOONS!', 'warn', 2.8);
  }

  if (state.monsterHp <= 0) {
    state.bossFreed = true;
    state.phase = 'despawning';
    state.phaseTimer = 2.6;
    state.windupTimer = 0;
    state.frostRingActive = false;
    state.killsCount++;
    for (const m of state.meteors) {
      if (m.active) {
        state.events.push({ type: 'fish_splash', x: m.x, y: m.targetY, z: m.z });
        m.active = false;
        m.y = -100;
      }
    }
    state.events.push({
      type: 'boss_freed',
      x: state.monsterX,
      y: state.monsterY + 5.8,
      z: state.monsterZ,
    });
    setCallout(state, 'The Hoarfather Bows — Freed!', 'good', 4.0);
  } else if (weakpoint) {
    setCallout(state, `MOUTH COUNTER! -${damage}`, 'good', 1.9);
  } else if (heavy) {
    setCallout(state, `HEAVY HIT! -${damage}`, 'good', 1.4);
  }
}

function selectAttackPattern(
  state: CombatState,
  boat: BoatState,
  rng: () => number,
): FishAttackPattern {
  const speed = Math.hypot(state.trackedVelX, state.trackedVelZ);
  const turningHard = Math.abs(state.trackedYawRate) > 0.25 || Math.abs(boat.yawRate) > 0.25;
  let pool: FishAttackPattern[];
  if (state.bossStage === 1) {
    // Phase 1 (The Sleeper): Direct Arc & Predictive Lead
    pool = speed < 2.5 ? ['direct', 'direct', 'lead'] : ['direct', 'lead', 'lead'];
  } else if (state.bossStage === 2) {
    // Phase 2 (The Hunter): adds Flank Cross
    pool = turningHard ? ['flank_cross', 'lead', 'flank_cross', 'direct'] : ['lead', 'flank_cross', 'direct'];
  } else {
    // Phase 3 (The Grief): adds Skim Volley
    pool = ['skim_fast', 'skim_fast', 'flank_cross', 'lead'];
  }

  let pick = pool[Math.floor(rng() * pool.length)];
  if (pick === state.lastPattern && state.repeatCount >= 1) {
    const others = (['direct', 'lead', 'flank_cross', 'skim_fast'] as FishAttackPattern[]).filter(
      (p) => p !== state.lastPattern,
    );
    pick = others[Math.floor(rng() * others.length)];
  }
  if (pick === state.lastPattern) state.repeatCount++;
  else {
    state.lastPattern = pick;
    state.repeatCount = 1;
  }
  return pick;
}

function launchMeteor(
  state: CombatState,
  boat: BoatState,
  pattern: FishAttackPattern,
  time: number,
  ampScale: number,
  speedScale: number,
): void {
  const slot = state.meteors.find((m) => !m.active);
  if (!slot) return;

  const vx = state.trackedVelX;
  const vz = state.trackedVelZ;
  const speed = Math.hypot(vx, vz);
  const rightX = Math.cos(boat.heading);
  const rightZ = -Math.sin(boat.heading);

  let targetX = boat.x;
  let targetZ = boat.z;
  let flightTime = 2.35;
  let arcHeight = 13.5;

  if (pattern === 'direct') {
    flightTime = 2.4;
    arcHeight = 15.0;
    targetX = boat.x + vx * 0.28;
    targetZ = boat.z + vz * 0.28;
  } else if (pattern === 'lead') {
    flightTime = 2.25;
    arcHeight = 13.0;
    const leadT = Math.min(1.55, flightTime * 0.72);
    const dx = vx * leadT;
    const dz = vz * leadT;
    const leadDist = Math.hypot(dx, dz);
    const scale = leadDist > 18 ? 18 / leadDist : 1;
    targetX = boat.x + dx * scale;
    targetZ = boat.z + dz * scale;
  } else if (pattern === 'flank_cross') {
    flightTime = 2.3;
    arcHeight = 12.2;
    const turnBias = Math.abs(state.trackedYawRate) > 0.12 ? Math.sign(-state.trackedYawRate) : state.flankSide;
    state.flankSide = -turnBias;
    const lateralOffset = 4.6 + Math.min(3.5, speed * 0.25);
    targetX = boat.x + vx * 0.85 + rightX * turnBias * lateralOffset;
    targetZ = boat.z + vz * 0.85 + rightZ * turnBias * lateralOffset;
  } else {
    flightTime = 1.85;
    arcHeight = 8.4;
    const leadT = Math.min(1.15, flightTime * 0.58);
    targetX = boat.x + vx * leadT;
    targetZ = boat.z + vz * leadT;
  }

  let startX: number;
  let startY: number;
  let startZ: number;
  if (state.mouthWorldPos) {
    startX = state.mouthWorldPos.x;
    startY = state.mouthWorldPos.y;
    startZ = state.mouthWorldPos.z;
  } else {
    startX = state.monsterX + Math.sin(state.monsterHeading) * 8.0;
    startY = state.monsterY + 6.7 * state.emergeFactor;
    startZ = state.monsterZ + Math.cos(state.monsterHeading) * 8.0;
  }

  const targetY = sampleWaveHeight(targetX, targetZ, time + flightTime, ampScale, speedScale);

  slot.id = state.nextId++;
  slot.active = true;
  slot.pattern = pattern;
  slot.startX = startX;
  slot.startY = startY;
  slot.startZ = startZ;
  slot.targetX = targetX;
  slot.targetY = targetY;
  slot.targetZ = targetZ;
  slot.x = startX;
  slot.y = startY;
  slot.z = startZ;
  slot.elapsed = 0;
  slot.flightTime = flightTime;
  slot.arcHeight = arcHeight;
  slot.spinAngle = 0;
  slot.nearWarned = false;
  slot.closestBoatDist = Math.hypot(startX - boat.x, startZ - boat.z);

  state.attackCount++;
  state.throwAnimTimer = 0.65;
  state.events.push({ type: 'monster_throw', x: startX, y: startY, z: startZ, pattern });
}

function distPointToSegmentSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) return (px - ax) ** 2 + (py - ay) ** 2 + (pz - az) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  return (px - (ax + abx * t)) ** 2 + (py - (ay + aby * t)) ** 2 + (pz - (az + abz * t)) ** 2;
}

function tickReloadSlot(slot: ReloadSlot, dt: number, slotId: ReloadSlotId, events: CombatEvent[]): void {
  slot.perfectFlashTimer = Math.max(0, slot.perfectFlashTimer - dt);
  slot.jamFlashTimer = Math.max(0, slot.jamFlashTimer - dt);
  if (slot.remaining > 0) {
    slot.remaining = Math.max(0, slot.remaining - dt);
    if (slot.remaining <= 0) {
      slot.perfectAttempted = false;
      events.push({ type: 'reload_complete', slot: slotId });
    }
  }
}

export interface CombatStepInputs {
  repairHeld: boolean;
  bowChargeHeld: boolean;
}

/**
 * Fixed-timestep combat simulation (pure TS, zero allocations).
 */
export function stepCombat(
  state: CombatState,
  boat: BoatState,
  time: number,
  rawDt: number,
  ampScale = 1.0,
  speedScale = 1.0,
  inputs: CombatStepInputs = { repairHeld: false, bowChargeHeld: false },
  rng: () => number = Math.random,
): CombatEvent[] {
  state.events.length = 0;
  const baseDt = Math.min(Math.max(rawDt, 0), 0.05);
  if (baseDt <= 0) return state.events;

  // Hit-stop / freeze frame pauses combat progression while UI/overlay animates
  if (state.hitStopTimer > 0) {
    state.hitStopTimer = Math.max(0, state.hitStopTimer - baseDt);
    state.bellOverlayTimer = Math.max(0, state.bellOverlayTimer - baseDt);
    state.screenShake = Math.max(0, state.screenShake - baseDt * 1.4);
    return state.events;
  }

  // Slow-motion from perfect dodge scales world dt
  const timeScale = state.slowMoTimer > 0 ? COMBAT_CONFIG.perfectDodgeSlowMoScale : 1.0;
  if (state.slowMoTimer > 0) {
    state.slowMoTimer = Math.max(0, state.slowMoTimer - baseDt);
  }
  const dt = baseDt * timeScale;

  // Pending full-power Resolve bell silence beat -> colossal detonation!
  if (state.bellPendingImpactTimer > 0) {
    state.bellPendingImpactTimer -= baseDt;
    if (state.bellPendingImpactTimer <= 0) {
      state.bellPendingImpactTimer = 0;
      state.events.push({
        type: 'resolve_bell_impact',
        x: state.bellImpactTargetX,
        y: state.bellImpactTargetY,
        z: state.bellImpactTargetZ,
      });
      if (state.phase === 'active' || state.phase === 'spawning') {
        applyBossDamage(
          state,
          COMBAT_CONFIG.resolveFullDamage,
          state.bellImpactTargetX,
          state.bellImpactTargetY,
          state.bellImpactTargetZ,
          true,
          false,
        );
      }
    }
  }

  // Decay timers
  state.hitFlashTimer = Math.max(0, state.hitFlashTimer - baseDt);
  state.staggerTimer = Math.max(0, state.staggerTimer - dt);
  state.roarTimer = Math.max(0, state.roarTimer - dt);
  state.throwAnimTimer = Math.max(0, state.throwAnimTimer - dt);
  state.hitVignetteTimer = Math.max(0, state.hitVignetteTimer - baseDt);
  state.cannonRecoil = Math.max(0, state.cannonRecoil - baseDt * 3.2);
  state.portRecoil = Math.max(0, state.portRecoil - baseDt * 3.2);
  state.starboardRecoil = Math.max(0, state.starboardRecoil - baseDt * 3.2);
  state.screenShake = Math.max(0, state.screenShake - baseDt * 2.4);
  state.calloutTimer = Math.max(0, state.calloutTimer - baseDt);
  state.bellOverlayTimer = Math.max(0, state.bellOverlayTimer - baseDt);
  state.ramCooldown = Math.max(0, state.ramCooldown - baseDt);
  state.repairCooldown = Math.max(0, state.repairCooldown - baseDt);
  state.lensBeadsTimer = Math.max(0, state.lensBeadsTimer - baseDt);

  // Trigger lens droplets after heavy wave plunge
  if (boat.waveImpact > 0.72) {
    state.lensBeadsTimer = Math.max(state.lensBeadsTimer, 1.4);
  }

  // Detect drift mini-boost trigger on release
  if (state.wasDrifting && !boat.drifting && boat.driftBoostTimer > 0.9) {
    state.events.push({ type: 'drift_boost', x: boat.x, y: boat.y, z: boat.z, strength: boat.driftBoostTimer });
    setCallout(state, 'Drift Boost!', 'good', 1.1);
  }
  state.wasDrifting = boat.drifting;

  // Tick reload timers
  tickReloadSlot(state.bow, baseDt, 'bow', state.events);
  tickReloadSlot(state.port, baseDt, 'port', state.events);
  tickReloadSlot(state.starboard, baseDt, 'starboard', state.events);

  // Bow charge timer (only while bow chaser is ready & button held)
  if (inputs.bowChargeHeld && state.bow.remaining <= 0 && !state.boatSunk && (state.phase === 'active' || state.phase === 'spawning')) {
    state.bowCharging = true;
    state.bowChargeTimer = Math.min(COMBAT_CONFIG.bowChargedMaxTime, state.bowChargeTimer + baseDt);
  } else if (!inputs.bowChargeHeld) {
    state.bowCharging = false;
    state.bowChargeTimer = 0;
  }

  // Fenn's repair (hold T for 4s -> +30 HP, 45s cooldown)
  if (inputs.repairHeld && !state.boatSunk && state.repairCooldown <= 0 && state.boatHp < state.boatMaxHp) {
    if (!state.repairHolding) {
      state.repairHolding = true;
      state.events.push({ type: 'repair_start' });
    }
    state.repairHoldTimer += baseDt;
    if (state.repairHoldTimer >= COMBAT_CONFIG.repairHoldDurationSec) {
      const gained = Math.min(COMBAT_CONFIG.repairHealAmount, state.boatMaxHp - state.boatHp);
      state.boatHp = Math.min(state.boatMaxHp, state.boatHp + COMBAT_CONFIG.repairHealAmount);
      state.repairHolding = false;
      state.repairHoldTimer = 0;
      state.repairCooldown = COMBAT_CONFIG.repairCooldownSec;
      state.events.push({ type: 'repair_complete', amount: gained, boatHp: state.boatHp });
      setCallout(state, `Repaired +${Math.round(gained)} HP`, 'good', 1.8);
    }
  } else {
    state.repairHolding = false;
    state.repairHoldTimer = 0;
  }

  // Track smoothed boat velocity for intelligent boss attacks
  const instVx = -Math.sin(boat.heading) * boat.speed;
  const instVz = -Math.cos(boat.heading) * boat.speed;
  const velLerp = 1 - Math.exp(-3.4 * dt);
  state.trackedVelX += (instVx - state.trackedVelX) * velLerp;
  state.trackedVelZ += (instVz - state.trackedVelZ) * velLerp;
  state.trackedYawRate += (boat.yawRate - state.trackedYawRate) * velLerp;

  // Boss lifecycle
  if (state.phase === 'spawning') {
    state.phaseTimer -= dt;
    const p = 1 - Math.max(0, state.phaseTimer / COMBAT_CONFIG.bossSpawnDuration);
    state.emergeFactor = 1 - (1 - p) ** 3;
    state.monsterY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale) - (1 - state.emergeFactor) * 11.5;
    state.monsterHeading = Math.atan2(boat.x - state.monsterX, boat.z - state.monsterZ);
    if (state.phaseTimer <= 0) {
      state.phase = 'active';
      state.emergeFactor = 1;
      state.throwCooldown = COMBAT_CONFIG.bossFirstMeteorDelay;
    }
  } else if (state.phase === 'active') {
    // Phase 2 (The Hunter): periodic ice dive leaving cracking line telegraph
    if (state.bossStage === 2 && !state.boatSunk) {
      if (state.bossDiveTimer > 0) {
        state.bossDiveTimer -= dt;
        state.emergeFactor = Math.max(0.08, state.bossDiveTimer / 2.2 * 0.25);
        state.monsterX += (state.diveTargetX - state.monsterX) * Math.min(1, dt * 3.0);
        state.monsterZ += (state.diveTargetZ - state.monsterZ) * Math.min(1, dt * 3.0);
        state.monsterY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale) - 11.5;
        if (state.bossDiveTimer <= 0) {
          state.bossDiveTimer = 0;
          state.emergeFactor = 1;
          state.bossDiveCooldown = 13.5;
          state.throwCooldown = 2.0;
          state.events.push({ type: 'boss_surface', x: state.monsterX, y: state.monsterY + 12, z: state.monsterZ });
          setCallout(state, 'He Surfaces!', 'warn', 1.4);
        }
      } else {
        state.bossDiveCooldown -= dt;
        if (state.bossDiveCooldown <= 0 && state.windupTimer <= 0) {
          const flankAng = boat.heading + (rng() > 0.5 ? 0.8 : -0.8);
          state.diveTargetX = boat.x - Math.sin(flankAng) * 44;
          state.diveTargetZ = boat.z - Math.cos(flankAng) * 44;
          state.bossDiveTimer = 2.2;
          state.events.push({
            type: 'boss_dive_start',
            x: state.monsterX,
            y: state.monsterY,
            z: state.monsterZ,
            targetX: state.diveTargetX,
            targetZ: state.diveTargetZ,
          });
          setCallout(state, 'Diving! Watch the Ice Crack!', 'warn', 1.8);
        }
      }
    }

    // Phase 3 (The Grief): closing frost ring around the arena
    if (state.bossStage === 3 && state.frostRingActive) {
      state.frostRingRadius = Math.max(34, state.frostRingRadius - dt * 1.45);
      const rDist = Math.hypot(boat.x - state.frostRingCenterX, boat.z - state.frostRingCenterZ);
      if (rDist > state.frostRingRadius) {
        const pullX = (state.frostRingCenterX - boat.x) / Math.max(0.1, rDist);
        const pullZ = (state.frostRingCenterZ - boat.z) / Math.max(0.1, rDist);
        boat.x += pullX * 6.5 * dt;
        boat.z += pullZ * 6.5 * dt;
      }
    }

    if (state.bossDiveTimer <= 0) {
      state.emergeFactor = 1;
      state.orbitDirTimer -= dt;
      if (state.orbitDirTimer <= 0) {
        state.orbitDir = -state.orbitDir;
        state.orbitDirTimer = 6.0 + rng() * 5.0;
      }
      state.orbitAngle = Math.max(-0.92, Math.min(0.92, state.orbitAngle + state.orbitDir * 0.24 * dt));

      const targetAngle = boat.heading + state.orbitAngle;
      const desiredDist = Math.max(
        COMBAT_CONFIG.bossMinRange,
        Math.min(COMBAT_CONFIG.bossMaxRange, COMBAT_CONFIG.bossPreferredRange + Math.sin(time * 0.45) * 5.5 + Math.max(0, boat.speed) * 0.28),
      );
      const goalX = boat.x - Math.sin(targetAngle) * desiredDist;
      const goalZ = boat.z - Math.cos(targetAngle) * desiredDist;
      const mLerp = 1 - Math.exp(-(state.staggerTimer > 0 ? 0.65 : 2.15) * dt);
      state.monsterX += (goalX - state.monsterX) * mLerp;
      state.monsterZ += (goalZ - state.monsterZ) * mLerp;
      state.monsterY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale) + Math.sin(time * 2.1) * 0.35 + (state.windupTimer > 0 ? 0.95 : 0);
      state.monsterHeading = Math.atan2(boat.x - state.monsterX, boat.z - state.monsterZ);
    }

    // Check high-speed ship RAM (> 24 kt)
    const speedKnots = Math.abs(boat.speed) * 1.94384;
    const bossDistXZ = Math.hypot(state.monsterX - boat.x, state.monsterZ - boat.z);
    if (
      !state.boatSunk &&
      state.ramCooldown <= 0 &&
      speedKnots >= COMBAT_CONFIG.ramMinSpeedKnots &&
      bossDistXZ <= COMBAT_CONFIG.ramContactRadius
    ) {
      state.ramCooldown = COMBAT_CONFIG.ramCooldownSec;
      boat.speed *= -0.25;
      boat.pitchVel += 0.9;
      const ramSelf = boat.bracing
        ? Math.round(COMBAT_CONFIG.ramSelfDamage * COMBAT_CONFIG.braceDamageMultiplier)
        : COMBAT_CONFIG.ramSelfDamage;
      state.boatHp = Math.max(1, state.boatHp - ramSelf);
      addResolve(state, COMBAT_CONFIG.resolveRamGain);
      state.events.push({
        type: 'ram_hit',
        x: boat.x - Math.sin(boat.heading) * 4.5,
        y: boat.y + 2.2,
        z: boat.z - Math.cos(boat.heading) * 4.5,
        damage: COMBAT_CONFIG.ramDamageBase,
        hpLeft: Math.max(0, state.monsterHp - COMBAT_CONFIG.ramDamageBase),
      });
      applyBossDamage(state, COMBAT_CONFIG.ramDamageBase, state.monsterX, state.monsterY + 4.0, state.monsterZ, true, false);
      setCallout(state, `RAM IMPACT! +${COMBAT_CONFIG.resolveRamGain} Resolve`, 'good', 1.8);
    }

    // Meteor attack cadence (5s gap, paused during dive)
    if (!state.boatSunk && state.bossDiveTimer <= 0) {
      if (state.windupTimer > 0) {
        state.windupTimer -= dt;
        if (state.windupTimer <= 0) {
          state.windupTimer = 0;
          launchMeteor(state, boat, state.windupPattern, time, ampScale, speedScale);
          state.throwCooldown = COMBAT_CONFIG.bossMeteorInterval;
        }
      } else {
        state.throwCooldown -= dt;
        if (state.throwCooldown <= COMBAT_CONFIG.bossMeteorWindup) {
          const pattern = selectAttackPattern(state, boat, rng);
          state.windupPattern = pattern;
          state.windupTimer = Math.max(0.05, state.throwCooldown);
          state.roarTimer = Math.max(state.roarTimer, 0.9);
          state.events.push({ type: 'monster_windup', x: state.monsterX, y: state.monsterY + 5.2, z: state.monsterZ, pattern });
        }
      }
    }
  } else if (state.phase === 'despawning') {
    state.phaseTimer -= dt;
    const progress = 1 - Math.max(0, state.phaseTimer / COMBAT_CONFIG.bossDespawnDuration);
    state.emergeFactor = Math.max(0, 1 - progress * progress);
    state.monsterY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale) - (1 - state.emergeFactor) * 14.0;
    if (state.phaseTimer <= 0) {
      state.phase = 'inactive';
      state.emergeFactor = 0;
      state.windupTimer = 0;
    }
  } else if (state.phase === 'dead') {
    state.phaseTimer -= dt;
    const progress = 1 - Math.max(0, state.phaseTimer / COMBAT_CONFIG.bossDeathDuration);
    state.deathRoll = progress * 1.15;
    state.emergeFactor = Math.max(0, 1 - Math.max(0, (progress - 0.15) / 0.85) ** 1.6);
    state.monsterY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale) - (1 - state.emergeFactor) * 16.0;
    if (state.phaseTimer <= 0) {
      state.phase = 'inactive';
      state.emergeFactor = 0;
      state.deathRoll = 0;
    }
  }

  // Update incoming Ice Meteors — dodging awards Resolve (NOT HP!)
  for (let i = 0; i < state.meteors.length; i++) {
    const m = state.meteors[i];
    if (!m.active) continue;
    m.elapsed += dt;
    m.spinAngle += dt * 7.5;
    const u = Math.min(1, m.elapsed / Math.max(0.01, m.flightTime));
    const eta = Math.max(0, m.flightTime - m.elapsed);

    m.x = m.startX + (m.targetX - m.startX) * u;
    m.z = m.startZ + (m.targetZ - m.startZ) * u;
    m.y = m.startY + (m.targetY - m.startY) * u + 4 * m.arcHeight * u * (1 - u);

    const distXZ = Math.hypot(m.x - boat.x, m.z - boat.z);
    if (distXZ < m.closestBoatDist) m.closestBoatDist = distXZ;

    if (!m.nearWarned && eta <= 0.85 && Math.hypot(m.targetX - boat.x, m.targetZ - boat.z) < 12.0) {
      m.nearWarned = true;
      state.events.push({ type: 'fish_near', x: m.x, y: m.y, z: m.z, eta });
    }

    const hitsDeckNow = u > 0.55 && m.y <= boat.y + 2.4 && distXZ <= COMBAT_CONFIG.boatHitRadius;
    if (hitsDeckNow || u >= 1) {
      m.active = false;
      const landingDist = Math.hypot(m.x - boat.x, m.z - boat.z);
      const hitBoat =
        !state.boatSunk &&
        (hitsDeckNow || landingDist <= COMBAT_CONFIG.boatHitRadius) &&
        state.phase !== 'inactive';

      if (hitBoat) {
        const dmg = boat.bracing
          ? Math.round(COMBAT_CONFIG.bossMouthMeteorDamage * COMBAT_CONFIG.braceDamageMultiplier)
          : COMBAT_CONFIG.bossMouthMeteorDamage;
        state.boatHp = Math.max(0, state.boatHp - dmg);
        state.hitsTakenCount++;
        state.hitVignetteTimer = 0.65;
        state.lensBeadsTimer = Math.max(state.lensBeadsTimer, 2.0);
        state.screenShake = Math.max(state.screenShake, boat.bracing ? 0.55 : 0.95);
        const hitSide = (m.x - boat.x) * Math.cos(boat.heading) - (m.z - boat.z) * Math.sin(boat.heading);
        boat.rollVel += (hitSide >= 0 ? -1 : 1) * (boat.bracing ? 0.75 : 1.45);
        boat.pitchVel += 0.55;

        state.events.push({
          type: 'fish_hit_boat',
          x: m.x,
          y: boat.y + 1.2,
          z: m.z,
          damage: dmg,
          boatHp: state.boatHp,
          braced: boat.bracing,
        });

        if (state.boatHp <= 0) {
          state.boatSunk = true;
          state.windupTimer = 0;
          state.events.push({ type: 'boat_sunk', x: boat.x, y: boat.y, z: boat.z });
          setCallout(state, 'Hull Breached!', 'danger', 4.0);
        } else {
          setCallout(state, boat.bracing ? `BRACED! -${dmg} HP` : `METEOR HIT! -${dmg} HP`, boat.bracing ? 'warn' : 'danger', 1.6);
        }
      } else {
        state.events.push({ type: 'fish_splash', x: m.x, y: m.targetY, z: m.z });
        if (landingDist < 18.0) {
          state.lensBeadsTimer = Math.max(state.lensBeadsTimer, 1.5);
        }
        if (!state.boatSunk && (state.phase === 'active' || state.phase === 'spawning')) {
          const isPerfect = landingDist <= COMBAT_CONFIG.perfectDodgeRadius || m.closestBoatDist <= COMBAT_CONFIG.perfectDodgeRadius;
          const isNear = landingDist <= COMBAT_CONFIG.nearDodgeRadius || m.closestBoatDist <= COMBAT_CONFIG.nearDodgeRadius;
          const resolveGain = isPerfect
            ? COMBAT_CONFIG.resolvePerfectDodgeGain
            : isNear
              ? COMBAT_CONFIG.resolveNearDodgeGain
              : Math.round(COMBAT_CONFIG.resolveNearDodgeGain * 0.5);
          state.dodgedCount++;
          addResolve(state, resolveGain);
          if (isPerfect) {
            state.perfectDodgeCount++;
            state.slowMoTimer = COMBAT_CONFIG.perfectDodgeSlowMoDuration;
            setCallout(state, `PERFECT DODGE! +${resolveGain} Resolve`, 'good', 1.6);
          } else {
            setCallout(state, `Dodged! +${resolveGain} Resolve`, 'good', 1.3);
          }
          state.events.push({
            type: 'fish_dodged',
            x: m.x,
            y: m.targetY,
            z: m.z,
            closestDist: landingDist,
            perfect: isPerfect,
            resolveGain,
          });
        }
      }
      m.y = -100;
    }
  }

  // Update player projectiles (bow, charged, broadside)
  const monsterCanBeHit = state.phase === 'active' || state.phase === 'spawning';
  const hitCenter = getMonsterHitCenter(state);
  const hitRadiusSq = (COMBAT_CONFIG.bossHitRadius + 1.25) ** 2;

  for (let i = 0; i < state.shots.length; i++) {
    const s = state.shots[i];
    if (!s.active) continue;
    s.prevX = s.x;
    s.prevY = s.y;
    s.prevZ = s.z;
    const stepX = s.vx * dt;
    const stepY = s.vy * dt;
    const stepZ = s.vz * dt;
    s.x += stepX;
    s.y += stepY;
    s.z += stepZ;
    s.vy -= s.gravity * dt;
    s.distTraveled += Math.hypot(stepX, stepY, stepZ);

    if (monsterCanBeHit) {
      const distSq = distPointToSegmentSq(hitCenter.x, hitCenter.y, hitCenter.z, s.prevX, s.prevY, s.prevZ, s.x, s.y, s.z);
      const lowerDistSq = distPointToSegmentSq(state.monsterX, state.monsterY + 2.0 * state.emergeFactor, state.monsterZ, s.prevX, s.prevY, s.prevZ, s.x, s.y, s.z);

      // Mouth weakpoint check while boss is charging a meteor!
      let mouthWeakpoint = false;
      if (state.windupTimer > 0 && state.mouthWorldPos) {
        const mDistSq = distPointToSegmentSq(
          state.mouthWorldPos.x,
          state.mouthWorldPos.y,
          state.mouthWorldPos.z,
          s.prevX,
          s.prevY,
          s.prevZ,
          s.x,
          s.y,
          s.z,
        );
        if (mDistSq <= 4.2 * 4.2) {
          mouthWeakpoint = true;
        }
      }

      if (mouthWeakpoint || distSq <= hitRadiusSq || lowerDistSq <= (COMBAT_CONFIG.bossHitRadius * 0.95) ** 2) {
        s.active = false;
        let dmg = s.damage;
        const isHeavy = s.kind === 'charged' || mouthWeakpoint;
        if (mouthWeakpoint) {
          dmg += COMBAT_CONFIG.bossMouthWeakpointBonus;
          state.windupTimer = 0; // cancel meteor blast in his mouth!
          state.throwCooldown = COMBAT_CONFIG.bossMeteorInterval + 1.5;
          addResolve(state, COMBAT_CONFIG.resolveChargedHitGain + 8);
        } else if (s.kind === 'charged') {
          addResolve(state, COMBAT_CONFIG.resolveChargedHitGain);
        } else if (s.kind === 'broadside') {
          addResolve(state, COMBAT_CONFIG.resolveBroadsideHitGain);
        }
        applyBossDamage(state, dmg, s.x, s.y, s.z, isHeavy, mouthWeakpoint);
        continue;
      }
    }

    const waveY = sampleWaveHeight(s.x, s.z, time, ampScale, speedScale);
    if (s.y <= waveY || s.distTraveled >= COMBAT_CONFIG.bowMaxRange) {
      s.active = false;
      state.events.push({ type: 'shot_miss_splash', x: s.x, y: waveY, z: s.z });
    }
  }

  return state.events;
}

export function buildCombatHudSnapshot(state: CombatState, boat: BoatState): CombatHudSnapshot {
  let incomingFishCount = 0;
  let nearestFishEtaSec: number | null = null;
  for (const m of state.meteors) {
    if (!m.active) continue;
    incomingFishCount++;
    const eta = Math.max(0, m.flightTime - m.elapsed);
    if (nearestFishEtaSec === null || eta < nearestFishEtaSec) nearestFishEtaSec = eta;
  }

  const dist = state.phase === 'inactive' ? 0 : Math.hypot(state.monsterX - boat.x, state.monsterZ - boat.z);
  const calloutAlpha =
    state.calloutTimer > 0
      ? Math.min(1, state.calloutTimer / Math.min(0.35, Math.max(0.08, state.calloutDuration * 0.35)))
      : 0;

  return {
    monsterPhase: state.phase,
    monsterHp: Math.ceil(state.monsterHp),
    monsterMaxHp: state.monsterMaxHp,
    monsterDistanceMeters: Math.round(dist),
    boatHp: Math.round(state.boatHp),
    boatMaxHp: state.boatMaxHp,
    boatSunk: state.boatSunk,
    ammo: state.bow.remaining <= 0 ? 1 : 0,
    reloadRemainingSec: state.bow.remaining,
    reloadDurationSec: state.bow.duration,
    throwCooldownSec: Math.max(0, state.throwCooldown),
    isWindingUp: state.windupTimer > 0 && state.phase === 'active',
    attackPatternLabel: ATTACK_PATTERN_LABELS[state.windupPattern],
    incomingFishCount,
    nearestFishEtaSec,
    regenActive: state.repairHolding,
    dodgedCount: state.dodgedCount,
    hitsTakenCount: state.hitsTakenCount,
    killsCount: state.killsCount,
    calloutText: state.calloutText,
    calloutTone: state.calloutTone,
    calloutAlpha,
    hitVignetteAlpha: Math.min(1, state.hitVignetteTimer / 0.65),
    phase1: {
      bowReloadRemaining: state.bow.remaining,
      bowReloadDuration: state.bow.duration,
      bowPerfectStart: COMBAT_CONFIG.perfectReloadWindowStart,
      bowPerfectEnd: COMBAT_CONFIG.perfectReloadWindowEnd,
      bowPerfectAttempted: state.bow.perfectAttempted,
      bowChargeRatio: state.bowCharging ? state.bowChargeTimer / COMBAT_CONFIG.bowChargedMaxTime : 0,
      portReloadRemaining: state.port.remaining,
      portReloadDuration: state.port.duration,
      portPerfectAttempted: state.port.perfectAttempted,
      starboardReloadRemaining: state.starboard.remaining,
      starboardReloadDuration: state.starboard.duration,
      starboardPerfectAttempted: state.starboard.perfectAttempted,
      resolve: Math.round(state.resolve),
      resolveMax: COMBAT_CONFIG.resolveMax,
      repairHolding: state.repairHolding,
      repairHoldProgress: Math.min(1, state.repairHoldTimer / COMBAT_CONFIG.repairHoldDurationSec),
      repairCooldownRemaining: state.repairCooldown,
      repairCooldownDuration: COMBAT_CONFIG.repairCooldownSec,
      bracing: boat.bracing,
      drifting: boat.drifting,
      driftCharge: boat.driftCharge,
      driftBoostActive: boat.driftBoostTimer > 0,
      perfectDodgeCount: state.perfectDodgeCount,
      bellOverlayTimer: state.bellOverlayTimer,
      bellOverlayTitle: state.bellOverlayTitle,
      bellOverlaySub: state.bellOverlaySub,
      bellSilenceBeat: state.bellPendingImpactTimer > 0,
      lensBeadsAlpha: Math.min(1, state.lensBeadsTimer / 1.4),
      hitStopActive: state.hitStopTimer > 0,
      bossStage: state.bossStage,
      bossStageLabel: BOSS_STAGE_LABELS[state.bossStage],
      bossDiving: state.bossDiveTimer > 0,
      harpoonHits: state.harpoonHits,
      frostRingActive: state.frostRingActive,
      frostRingRadius: state.frostRingRadius,
    },
  };
}
