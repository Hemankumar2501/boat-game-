import type { BoatState, CombatHudSnapshot, FishAttackPattern, MonsterPhase } from './types';
import { sampleWaveHeight } from './waves';

export const MONSTER_CONSTANTS = {
  monsterMaxHp: 5,
  boatMaxHp: 100,
  fishDamage: 20,
  dodgeHealInstant: 3.5,
  dodgeRegenRate: 3.2, // slow HP/s recovery while dodging
  dodgeRegenDuration: 8.5, // seconds regen lasts after each dodge
  reloadDuration: 30.0, // catch: 30s reload per single bullet!
  throwInterval: 5.0, // 5-second gap between fish-throw attacks
  firstThrowDelay: 3.2, // brief dramatic pause after breaching
  throwWindup: 1.25, // readable windup/telegraph before launching fish
  preferredRange: 48.0, // towering Ice Creature combat distance ahead of VOC ship
  minRange: 36.0,
  maxRange: 64.0,
  boatHitRadius: 3.6, // fair ship hitbox for late-turn dodging
  monsterHitRadius: 7.4, // matches towering 12.4m Ice Creature torso/head/jaws
  monsterCenterHeight: 6.2, // vertical center of torso/head above waterline
  projectileSpeed: 96.0, // fast incandescent cannon shot
  projectileMaxRange: 160.0,
  projectileHitPadding: 1.15,
  spawnDuration: 1.65,
  despawnDuration: 1.35,
  deathDuration: 3.1,
  maxActiveFish: 8,
  maxActiveShots: 4,
};

export interface FishProjectile {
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

export interface PlayerShot {
  id: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  distTraveled: number;
}

export type CombatEvent =
  | { type: 'monster_spawn'; x: number; y: number; z: number }
  | { type: 'monster_despawn'; x: number; y: number; z: number }
  | { type: 'monster_windup'; x: number; y: number; z: number; pattern: FishAttackPattern }
  | { type: 'monster_throw'; x: number; y: number; z: number; pattern: FishAttackPattern }
  | { type: 'fish_near'; x: number; y: number; z: number; eta: number }
  | { type: 'fish_hit_boat'; x: number; y: number; z: number; damage: number; boatHp: number }
  | { type: 'fish_dodged'; x: number; y: number; z: number; closestDist: number }
  | { type: 'fish_splash'; x: number; y: number; z: number }
  | { type: 'cannon_fire'; x: number; y: number; z: number; dx: number; dy: number; dz: number }
  | { type: 'reload_complete' }
  | { type: 'monster_hit'; x: number; y: number; z: number; hpLeft: number }
  | { type: 'shot_miss_splash'; x: number; y: number; z: number }
  | { type: 'monster_killed'; x: number; y: number; z: number }
  | { type: 'boat_sunk'; x: number; y: number; z: number };

export interface MonsterCombatState {
  phase: MonsterPhase;
  phaseTimer: number;
  monsterX: number;
  monsterY: number;
  monsterZ: number;
  monsterHeading: number;
  orbitAngle: number; // angle relative to boat heading (0 = straight ahead)
  orbitDir: number; // +1 or -1 circling direction
  orbitDirTimer: number;
  monsterHp: number;
  monsterMaxHp: number;
  emergeFactor: number; // 0 = submerged, 1 = fully surfaced

  // Attack cadence & AI tracking
  throwCooldown: number; // counts down to 0 over throwInterval (5.0s)
  windupTimer: number; // >0 while rearing up & holding fish
  windupPattern: FishAttackPattern;
  lastPattern: FishAttackPattern | null;
  repeatCount: number;
  attackCount: number;
  throwAnimTimer: number; // brief follow-through after launch
  roarTimer: number;
  hitFlashTimer: number;
  staggerTimer: number;
  deathRoll: number;

  // Smoothed observation of boat movement so monster anticipates turns
  trackedVelX: number;
  trackedVelZ: number;
  trackedYawRate: number;
  flankSide: number;

  // Boat combat health & dodge regeneration
  boatHp: number;
  boatMaxHp: number;
  boatSunk: boolean;
  hitVignetteTimer: number;
  dodgeRegenTimer: number;
  screenShake: number;
  dodgedCount: number;
  hitsTakenCount: number;
  killsCount: number;

  // Single-bullet cannon with 30-second reload
  ammo: number;
  reloadTimer: number; // seconds left when ammo === 0
  cannonRecoil: number;

  // Pools
  fishes: FishProjectile[];
  shots: PlayerShot[];
  nextId: number;

  // UI callout banner
  calloutText: string;
  calloutTone: 'neutral' | 'good' | 'danger' | 'warn';
  calloutTimer: number;
  calloutDuration: number;

  // Pending exact world-space mouth coordinate supplied by 3D Ice Creature rig
  mouthWorldPos: { x: number; y: number; z: number } | null;

  // Events flushed each step
  events: CombatEvent[];
}

export const ATTACK_PATTERN_LABELS: Record<FishAttackPattern, string> = {
  direct: 'Direct Arc',
  lead: 'Predictive Lead',
  flank_cross: 'Flank Cross',
  skim_fast: 'Skim Volley',
};

function createFishSlot(): FishProjectile {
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

function createShotSlot(): PlayerShot {
  return {
    id: 0,
    active: false,
    x: 0,
    y: -100,
    z: 0,
    prevX: 0,
    prevY: -100,
    prevZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    distTraveled: 0,
  };
}

export function createInitialCombatState(): MonsterCombatState {
  return {
    phase: 'inactive',
    phaseTimer: 0,
    monsterX: 0,
    monsterY: -18,
    monsterZ: -45,
    monsterHeading: 0,
    orbitAngle: 0.18,
    orbitDir: 1,
    orbitDirTimer: 7.0,
    monsterHp: MONSTER_CONSTANTS.monsterMaxHp,
    monsterMaxHp: MONSTER_CONSTANTS.monsterMaxHp,
    emergeFactor: 0,

    throwCooldown: MONSTER_CONSTANTS.firstThrowDelay,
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

    boatHp: MONSTER_CONSTANTS.boatMaxHp,
    boatMaxHp: MONSTER_CONSTANTS.boatMaxHp,
    boatSunk: false,
    hitVignetteTimer: 0,
    dodgeRegenTimer: 0,
    screenShake: 0,
    dodgedCount: 0,
    hitsTakenCount: 0,
    killsCount: 0,

    ammo: 1,
    reloadTimer: 0,
    cannonRecoil: 0,

    fishes: Array.from({ length: MONSTER_CONSTANTS.maxActiveFish }, createFishSlot),
    shots: Array.from({ length: MONSTER_CONSTANTS.maxActiveShots }, createShotSlot),
    nextId: 1,

    calloutText: '',
    calloutTone: 'neutral',
    calloutTimer: 0,
    calloutDuration: 2.0,

    mouthWorldPos: null,

    events: [],
  };
}

function setCallout(
  state: MonsterCombatState,
  text: string,
  tone: 'neutral' | 'good' | 'danger' | 'warn',
  duration = 2.0,
): void {
  state.calloutText = text;
  state.calloutTone = tone;
  state.calloutTimer = duration;
  state.calloutDuration = duration;
}

/**
 * Full reset (used when resetting boat position or repairing after sinking).
 */
export function resetCombatState(state: MonsterCombatState, preserveKills = true): void {
  const kills = preserveKills ? state.killsCount : 0;
  const fresh = createInitialCombatState();
  fresh.killsCount = kills;
  Object.assign(state, fresh);
}

/**
 * Repairs the boat after sinking (keeps monster battle active if desired, or resets HP/ammo).
 */
export function repairBoat(state: MonsterCombatState): void {
  state.boatHp = MONSTER_CONSTANTS.boatMaxHp;
  state.boatSunk = false;
  state.hitVignetteTimer = 0;
  state.dodgeRegenTimer = 0;
  state.ammo = 1;
  state.reloadTimer = 0;
  // Clear any in-flight fish right on top of the boat so repair feels fair
  for (const f of state.fishes) {
    f.active = false;
    f.y = -100;
  }
  state.windupTimer = 0;
  if (state.phase === 'active') {
    state.throwCooldown = 3.5;
  }
  setCallout(state, 'Hull Repaired · Ready', 'good', 2.0);
}

/**
 * Toggles the Monster Spawner button:
 * - If inactive / despawning / dead -> spawns a fresh monster ahead of the boat.
 * - If spawning / active -> sends the monster retreating beneath the waves.
 */
export function toggleMonsterSpawner(
  state: MonsterCombatState,
  boat: BoatState,
  time: number,
  ampScale = 1.0,
  speedScale = 1.0,
): 'spawned' | 'dismissed' {
  if (state.phase === 'spawning' || state.phase === 'active') {
    state.phase = 'despawning';
    state.phaseTimer = MONSTER_CONSTANTS.despawnDuration;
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

  // Spawn fresh monster ahead of the boat's current bow heading
  const spawnDist = MONSTER_CONSTANTS.preferredRange + 4.0;
  const sideBias = (Math.random() > 0.5 ? 1 : -1) * 0.22;
  const angle = boat.heading + sideBias;
  const mx = boat.x - Math.sin(angle) * spawnDist;
  const mz = boat.z - Math.cos(angle) * spawnDist;
  const waveY = sampleWaveHeight(mx, mz, time, ampScale, speedScale);

  state.phase = 'spawning';
  state.phaseTimer = MONSTER_CONSTANTS.spawnDuration;
  state.monsterX = mx;
  state.monsterZ = mz;
  state.monsterY = waveY - 12.0;
  state.monsterHeading = Math.atan2(boat.x - mx, boat.z - mz);
  state.orbitAngle = sideBias;
  state.orbitDir = sideBias >= 0 ? -1 : 1;
  state.orbitDirTimer = 6.5;
  state.monsterHp = MONSTER_CONSTANTS.monsterMaxHp;
  state.monsterMaxHp = MONSTER_CONSTANTS.monsterMaxHp;
  state.emergeFactor = 0;
  state.throwCooldown = MONSTER_CONSTANTS.firstThrowDelay;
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

  // If player sunk previously, restoring spawn cleanly revives the hull
  if (state.boatSunk) {
    state.boatHp = MONSTER_CONSTANTS.boatMaxHp;
    state.boatSunk = false;
    state.ammo = 1;
    state.reloadTimer = 0;
  }

  for (const f of state.fishes) {
    f.active = false;
    f.y = -100;
  }

  state.events.push({ type: 'monster_spawn', x: mx, y: waveY, z: mz });
  setCallout(state, 'Ice Creature Appeared!', 'warn', 2.4);
  return 'spawned';
}

/**
 * Computes monster center hitbox in world coordinates (matching the 3D head/neck/torso).
 */
export function getMonsterHitCenter(state: MonsterCombatState): { x: number; y: number; z: number } {
  const emergeLift = state.emergeFactor * MONSTER_CONSTANTS.monsterCenterHeight;
  return {
    x: state.monsterX,
    y: state.monsterY + emergeLift,
    z: state.monsterZ,
  };
}

/**
 * Fires the boat's single-round cannon toward a 3D target point.
 * Triggers a strict 30-second reload timer whether the shot hits or misses.
 */
export function firePlayerShot(
  state: MonsterCombatState,
  muzzleX: number,
  muzzleY: number,
  muzzleZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
): boolean {
  if (state.boatSunk) return false;
  if (state.ammo <= 0 || state.reloadTimer > 0) return false;
  if (state.phase !== 'spawning' && state.phase !== 'active') return false;

  const slot = state.shots.find((s) => !s.active);
  if (!slot) return false;

  const dx = targetX - muzzleX;
  const dy = targetY - muzzleY;
  const dz = targetZ - muzzleZ;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.001) return false;

  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;

  slot.id = state.nextId++;
  slot.active = true;
  slot.x = muzzleX;
  slot.y = muzzleY;
  slot.z = muzzleZ;
  slot.prevX = muzzleX;
  slot.prevY = muzzleY;
  slot.prevZ = muzzleZ;
  slot.vx = ndx * MONSTER_CONSTANTS.projectileSpeed;
  slot.vy = ndy * MONSTER_CONSTANTS.projectileSpeed;
  slot.vz = ndz * MONSTER_CONSTANTS.projectileSpeed;
  slot.distTraveled = 0;

  // Enforce single bullet + 30-second reload!
  state.ammo = 0;
  state.reloadTimer = MONSTER_CONSTANTS.reloadDuration;
  state.cannonRecoil = 1.0;
  state.screenShake = Math.max(state.screenShake, 0.35);

  state.events.push({
    type: 'cannon_fire',
    x: muzzleX,
    y: muzzleY,
    z: muzzleZ,
    dx: ndx,
    dy: ndy,
    dz: ndz,
  });
  return true;
}

/**
 * Picks the next fish-throw attack pattern by inspecting the boat's movement.
 */
function selectAttackPattern(
  state: MonsterCombatState,
  boat: BoatState,
  rng: () => number,
): FishAttackPattern {
  const speed = Math.hypot(state.trackedVelX, state.trackedVelZ);
  const turningHard = Math.abs(state.trackedYawRate) > 0.25 || Math.abs(boat.yawRate) > 0.25;

  let pool: FishAttackPattern[];
  if (speed < 2.5) {
    // Boat is slow/stopped: mix direct lobs, fast skims & cross-flanks
    pool = ['direct', 'skim_fast', 'flank_cross', 'direct'];
  } else if (turningHard) {
    // Boat is actively dodging/turning: mix flank cuts & predictive leads
    pool = ['flank_cross', 'lead', 'skim_fast', 'direct'];
  } else {
    // Boat cruising steadily: favor predictive lead shots + occasional curveball
    pool = ['lead', 'lead', 'flank_cross', 'skim_fast', 'direct'];
  }

  let pick = pool[Math.floor(rng() * pool.length)];
  if (pick === state.lastPattern && state.repeatCount >= 1) {
    const others = (['direct', 'lead', 'flank_cross', 'skim_fast'] as FishAttackPattern[]).filter(
      (p) => p !== state.lastPattern,
    );
    pick = others[Math.floor(rng() * others.length)];
  }

  if (pick === state.lastPattern) {
    state.repeatCount++;
  } else {
    state.lastPattern = pick;
    state.repeatCount = 1;
  }
  return pick;
}

/**
 * Computes fish projectile trajectory parameters for the chosen movement-aware pattern.
 */
function computeFishThrowTarget(
  state: MonsterCombatState,
  boat: BoatState,
  pattern: FishAttackPattern,
  time: number,
  ampScale: number,
  speedScale: number,
): { targetX: number; targetY: number; targetZ: number; flightTime: number; arcHeight: number } {
  const vx = state.trackedVelX;
  const vz = state.trackedVelZ;
  const speed = Math.hypot(vx, vz);

  // Right vector relative to boat heading (heading 0 faces -Z)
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
    // Predict boat movement but cap lead distance so turning sharply as fish nears dodges cleanly!
    const leadT = Math.min(1.55, flightTime * 0.72);
    const dx = vx * leadT;
    const dz = vz * leadT;
    const leadDist = Math.hypot(dx, dz);
    const maxLead = 18.0;
    const scale = leadDist > maxLead ? maxLead / leadDist : 1;
    targetX = boat.x + dx * scale;
    targetZ = boat.z + dz * scale;
  } else if (pattern === 'flank_cross') {
    flightTime = 2.3;
    arcHeight = 12.2;
    // Predict forward drift + bias laterally toward the side the boat tends to turn into
    const turnBias = Math.abs(state.trackedYawRate) > 0.12
      ? Math.sign(-state.trackedYawRate) // yawRate < 0 means turning starboard (+right)
      : state.flankSide;
    state.flankSide = -turnBias;
    const lateralOffset = 4.6 + Math.min(3.5, speed * 0.25);
    targetX = boat.x + vx * 0.85 + rightX * turnBias * lateralOffset;
    targetZ = boat.z + vz * 0.85 + rightZ * turnBias * lateralOffset;
  } else {
    // skim_fast: brisk flatter arc aimed moderately ahead of the bow
    flightTime = 1.85;
    arcHeight = 8.4;
    const leadT = Math.min(1.15, flightTime * 0.58);
    targetX = boat.x + vx * leadT;
    targetZ = boat.z + vz * leadT;
  }

  const targetY = sampleWaveHeight(targetX, targetZ, time + flightTime, ampScale, speedScale);
  return { targetX, targetY, targetZ, flightTime, arcHeight };
}

function launchFish(
  state: MonsterCombatState,
  boat: BoatState,
  pattern: FishAttackPattern,
  time: number,
  ampScale: number,
  speedScale: number,
): void {
  const slot = state.fishes.find((f) => !f.active);
  if (!slot) return;

  const { targetX, targetY, targetZ, flightTime, arcHeight } = computeFishThrowTarget(
    state,
    boat,
    pattern,
    time,
    ampScale,
    speedScale,
  );

  // Release ice meteor directly from the Ice Creature's open mouth!
  let startX: number;
  let startY: number;
  let startZ: number;
  if (state.mouthWorldPos) {
    startX = state.mouthWorldPos.x;
    startY = state.mouthWorldPos.y;
    startZ = state.mouthWorldPos.z;
  } else {
    const fwdX = Math.sin(state.monsterHeading);
    const fwdZ = Math.cos(state.monsterHeading);
    startX = state.monsterX + fwdX * 8.0;
    startY = state.monsterY + 6.7 * state.emergeFactor;
    startZ = state.monsterZ + fwdZ * 8.0;
  }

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
  state.events.push({
    type: 'monster_throw',
    x: startX,
    y: startY,
    z: startZ,
    pattern,
  });
}

/**
 * Closest point distance squared between segment AB and point P (for zero-tunneling cannon hit detection).
 */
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
  if (lenSq < 1e-8) {
    return (px - ax) ** 2 + (py - ay) ** 2 + (pz - az) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
}

/**
 * Advances monster AI, throwing cadence (5s gap), varied movement-tracking fish throws,
 * player cannon projectiles, 30s reload timer, dodge detection, and slow HP regeneration.
 */
export function stepMonsterCombat(
  state: MonsterCombatState,
  boat: BoatState,
  time: number,
  rawDt: number,
  ampScale = 1.0,
  speedScale = 1.0,
  rng: () => number = Math.random,
): CombatEvent[] {
  state.events.length = 0;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return state.events;

  // Decay visual timers
  state.hitFlashTimer = Math.max(0, state.hitFlashTimer - dt);
  state.staggerTimer = Math.max(0, state.staggerTimer - dt);
  state.roarTimer = Math.max(0, state.roarTimer - dt);
  state.throwAnimTimer = Math.max(0, state.throwAnimTimer - dt);
  state.hitVignetteTimer = Math.max(0, state.hitVignetteTimer - dt);
  state.cannonRecoil = Math.max(0, state.cannonRecoil - dt * 2.8);
  state.screenShake = Math.max(0, state.screenShake - dt * 2.4);
  state.calloutTimer = Math.max(0, state.calloutTimer - dt);

  // Track smoothed boat velocity & yaw rate for intelligent monster attack patterns
  const instVx = -Math.sin(boat.heading) * boat.speed;
  const instVz = -Math.cos(boat.heading) * boat.speed;
  const velLerp = 1 - Math.exp(-3.4 * dt);
  state.trackedVelX += (instVx - state.trackedVelX) * velLerp;
  state.trackedVelZ += (instVz - state.trackedVelZ) * velLerp;
  state.trackedYawRate += (boat.yawRate - state.trackedYawRate) * velLerp;

  // Always tick the 30-second single-bullet reload (even if monster is dismissed, prevents cheese!)
  if (state.ammo <= 0 && state.reloadTimer > 0) {
    state.reloadTimer = Math.max(0, state.reloadTimer - dt);
    if (state.reloadTimer <= 0) {
      state.ammo = 1;
      state.reloadTimer = 0;
      state.events.push({ type: 'reload_complete' });
      if (state.phase === 'active' || state.phase === 'spawning') {
        setCallout(state, 'Cannon Reloaded!', 'good', 2.0);
      }
    }
  }

  // Slow continuous health regeneration while dodging!
  if (!state.boatSunk && state.dodgeRegenTimer > 0) {
    state.dodgeRegenTimer = Math.max(0, state.dodgeRegenTimer - dt);
    if (state.boatHp < state.boatMaxHp) {
      state.boatHp = Math.min(state.boatMaxHp, state.boatHp + MONSTER_CONSTANTS.dodgeRegenRate * dt);
    }
  }

  // --- Monster lifecycle state machine ---
  if (state.phase === 'spawning') {
    state.phaseTimer -= dt;
    const progress = 1 - Math.max(0, state.phaseTimer / MONSTER_CONSTANTS.spawnDuration);
    // Smooth ease-out breach
    state.emergeFactor = 1 - (1 - progress) ** 3;
    const waveY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale);
    state.monsterY = waveY - (1 - state.emergeFactor) * 11.5;
    state.monsterHeading = Math.atan2(boat.x - state.monsterX, boat.z - state.monsterZ);
    if (state.phaseTimer <= 0) {
      state.phase = 'active';
      state.emergeFactor = 1;
      state.throwCooldown = MONSTER_CONSTANTS.firstThrowDelay;
    }
  } else if (state.phase === 'active') {
    state.emergeFactor = 1;

    // Gradually circle around the boat's forward hemisphere so player always has a dramatic view
    state.orbitDirTimer -= dt;
    if (state.orbitDirTimer <= 0) {
      state.orbitDir = -state.orbitDir;
      state.orbitDirTimer = 6.0 + rng() * 5.0;
    }
    state.orbitAngle += state.orbitDir * 0.24 * dt;
    state.orbitAngle = Math.max(-0.92, Math.min(0.92, state.orbitAngle));

    const targetAngle = boat.heading + state.orbitAngle;
    const desiredDist =
      MONSTER_CONSTANTS.preferredRange +
      Math.sin(time * 0.45) * 5.5 +
      Math.max(0, boat.speed) * 0.28;
    const clampedDist = Math.max(
      MONSTER_CONSTANTS.minRange,
      Math.min(MONSTER_CONSTANTS.maxRange, desiredDist),
    );
    const goalX = boat.x - Math.sin(targetAngle) * clampedDist;
    const goalZ = boat.z - Math.cos(targetAngle) * clampedDist;

    // Fast enough to pace the boat while dodging, slightly sluggish when staggered
    const moveRate = state.staggerTimer > 0 ? 0.65 : 2.15;
    const mLerp = 1 - Math.exp(-moveRate * dt);
    state.monsterX += (goalX - state.monsterX) * mLerp;
    state.monsterZ += (goalZ - state.monsterZ) * mLerp;

    const waveY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale);
    const bob = Math.sin(time * 2.1) * 0.35 + (state.windupTimer > 0 ? 0.95 : 0);
    state.monsterY = waveY + bob;
    state.monsterHeading = Math.atan2(boat.x - state.monsterX, boat.z - state.monsterZ);

    // Attack cadence: 5.0-second gap between fish throws (paused if player boat sunk)
    if (!state.boatSunk) {
      if (state.windupTimer > 0) {
        state.windupTimer -= dt;
        if (state.windupTimer <= 0) {
          state.windupTimer = 0;
          launchFish(state, boat, state.windupPattern, time, ampScale, speedScale);
          // Enforce exact 5.0-second gap before next attack windup/throw cycle completes!
          state.throwCooldown = MONSTER_CONSTANTS.throwInterval;
        }
      } else {
        state.throwCooldown -= dt;
        if (state.throwCooldown <= MONSTER_CONSTANTS.throwWindup) {
          const pattern = selectAttackPattern(state, boat, rng);
          state.windupPattern = pattern;
          state.windupTimer = Math.max(0.05, state.throwCooldown);
          state.roarTimer = Math.max(state.roarTimer, 0.9);
          state.events.push({
            type: 'monster_windup',
            x: state.monsterX,
            y: state.monsterY + 5.2,
            z: state.monsterZ,
            pattern,
          });
        }
      }
    }
  } else if (state.phase === 'despawning') {
    state.phaseTimer -= dt;
    const progress = 1 - Math.max(0, state.phaseTimer / MONSTER_CONSTANTS.despawnDuration);
    state.emergeFactor = Math.max(0, 1 - progress * progress);
    const waveY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale);
    state.monsterY = waveY - (1 - state.emergeFactor) * 14.0;
    if (state.phaseTimer <= 0) {
      state.phase = 'inactive';
      state.emergeFactor = 0;
      state.windupTimer = 0;
    }
  } else if (state.phase === 'dead') {
    state.phaseTimer -= dt;
    const progress = 1 - Math.max(0, state.phaseTimer / MONSTER_CONSTANTS.deathDuration);
    state.deathRoll = progress * 1.15;
    state.emergeFactor = Math.max(0, 1 - Math.max(0, (progress - 0.15) / 0.85) ** 1.6);
    const waveY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale);
    state.monsterY = waveY - (1 - state.emergeFactor) * 16.0;
    if (state.phaseTimer <= 0) {
      state.phase = 'inactive';
      state.emergeFactor = 0;
      state.deathRoll = 0;
    }
  }

  // --- Update flying fish projectiles ---
  for (let i = 0; i < state.fishes.length; i++) {
    const f = state.fishes[i];
    if (!f.active) continue;

    f.elapsed += dt;
    f.spinAngle += dt * 7.5;
    const u = Math.min(1, f.elapsed / Math.max(0.01, f.flightTime));
    const eta = Math.max(0, f.flightTime - f.elapsed);

    // Smooth parabolic arc from monster's raised claw to water landing zone
    f.x = f.startX + (f.targetX - f.startX) * u;
    f.z = f.startZ + (f.targetZ - f.startZ) * u;
    const baseY = f.startY + (f.targetY - f.startY) * u;
    f.y = baseY + 4 * f.arcHeight * u * (1 - u);

    const boatDistXZ = Math.hypot(f.x - boat.x, f.z - boat.z);
    if (boatDistXZ < f.closestBoatDist) f.closestBoatDist = boatDistXZ;

    // Alert when a fish gets near so player can turn the boat!
    if (!f.nearWarned && eta <= 0.85 && Math.hypot(f.targetX - boat.x, f.targetZ - boat.z) < 11.5) {
      f.nearWarned = true;
      state.events.push({ type: 'fish_near', x: f.x, y: f.y, z: f.z, eta });
    }

    // Mid-flight direct hull collision check when descending near deck height
    const hitsDeckNow =
      u > 0.55 &&
      f.y <= boat.y + 2.4 &&
      boatDistXZ <= MONSTER_CONSTANTS.boatHitRadius;

    if (hitsDeckNow || u >= 1) {
      f.active = false;
      const landingDist = Math.hypot(f.x - boat.x, f.z - boat.z);
      const hitBoat =
        !state.boatSunk &&
        (hitsDeckNow || landingDist <= MONSTER_CONSTANTS.boatHitRadius) &&
        state.phase !== 'inactive';

      if (hitBoat) {
        state.boatHp = Math.max(0, state.boatHp - MONSTER_CONSTANTS.fishDamage);
        state.hitsTakenCount++;
        state.hitVignetteTimer = 0.65;
        state.dodgeRegenTimer = 0; // getting hit interrupts healing regen!
        state.screenShake = Math.max(state.screenShake, 0.95);
        // Physical impact knockback roll on the boat
        const hitSide = (f.x - boat.x) * Math.cos(boat.heading) - (f.z - boat.z) * Math.sin(boat.heading);
        boat.rollVel += (hitSide >= 0 ? -1 : 1) * 1.45;
        boat.pitchVel += 0.55;

        state.events.push({
          type: 'fish_hit_boat',
          x: f.x,
          y: boat.y + 1.2,
          z: f.z,
          damage: MONSTER_CONSTANTS.fishDamage,
          boatHp: state.boatHp,
        });

        if (state.boatHp <= 0) {
          state.boatSunk = true;
          state.windupTimer = 0;
          state.events.push({ type: 'boat_sunk', x: boat.x, y: boat.y, z: boat.z });
          setCallout(state, 'Hull Breached!', 'danger', 4.0);
        } else {
          setCallout(state, `METEOR HIT! -${MONSTER_CONSTANTS.fishDamage} HP`, 'danger', 1.8);
        }
      } else {
        state.events.push({ type: 'fish_splash', x: f.x, y: f.targetY, z: f.z });
        // Count as a dodge if the monster is still fighting and player is alive
        if (!state.boatSunk && (state.phase === 'active' || state.phase === 'spawning')) {
          state.dodgedCount++;
          state.dodgeRegenTimer = MONSTER_CONSTANTS.dodgeRegenDuration;
          state.boatHp = Math.min(
            state.boatMaxHp,
            state.boatHp + MONSTER_CONSTANTS.dodgeHealInstant,
          );
          state.events.push({
            type: 'fish_dodged',
            x: f.x,
            y: f.targetY,
            z: f.z,
            closestDist: landingDist,
          });
          setCallout(state, 'Meteor Dodged! +HP Regen', 'good', 1.8);
        }
      }
      f.y = -100;
    }
  }

  // --- Update player cannon shots ---
  const monsterCanBeHit = state.phase === 'active' || state.phase === 'spawning';
  const hitCenter = getMonsterHitCenter(state);
  const hitRadius = MONSTER_CONSTANTS.monsterHitRadius + MONSTER_CONSTANTS.projectileHitPadding;
  const hitRadiusSq = hitRadius * hitRadius;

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
    s.distTraveled += Math.hypot(stepX, stepY, stepZ);

    // Slight realistic gravity arc on cannonball
    s.vy -= 4.2 * dt;

    if (monsterCanBeHit) {
      const distSq = distPointToSegmentSq(
        hitCenter.x,
        hitCenter.y,
        hitCenter.z,
        s.prevX,
        s.prevY,
        s.prevZ,
        s.x,
        s.y,
        s.z,
      );
      // Also allow hitting the lower exposed neck/base
      const lowerDistSq = distPointToSegmentSq(
        state.monsterX,
        state.monsterY + 1.8 * state.emergeFactor,
        state.monsterZ,
        s.prevX,
        s.prevY,
        s.prevZ,
        s.x,
        s.y,
        s.z,
      );

      if (distSq <= hitRadiusSq || lowerDistSq <= (hitRadius * 0.9) ** 2) {
        s.active = false;
        state.monsterHp = Math.max(0, state.monsterHp - 1);
        state.hitFlashTimer = 0.42;
        state.staggerTimer = 0.9;
        state.screenShake = Math.max(state.screenShake, 0.55);

        state.events.push({
          type: 'monster_hit',
          x: s.x,
          y: s.y,
          z: s.z,
          hpLeft: state.monsterHp,
        });

        if (state.monsterHp <= 0) {
          state.phase = 'dead';
          state.phaseTimer = MONSTER_CONSTANTS.deathDuration;
          state.windupTimer = 0;
          state.killsCount++;
          // Clear airborne fish on monster death!
          for (const f of state.fishes) {
            if (f.active) {
              state.events.push({ type: 'fish_splash', x: f.x, y: f.targetY, z: f.z });
              f.active = false;
              f.y = -100;
            }
          }
          state.events.push({
            type: 'monster_killed',
            x: state.monsterX,
            y: state.monsterY + 5.8,
            z: state.monsterZ,
          });
          setCallout(state, 'Ice Creature Obliterated!', 'good', 4.2);
        } else {
          const hitsDone = state.monsterMaxHp - state.monsterHp;
          setCallout(state, `Direct Hit! ${hitsDone}/${state.monsterMaxHp}`, 'good', 2.2);
        }
        continue;
      }
    }

    const waveY = sampleWaveHeight(s.x, s.z, time, ampScale, speedScale);
    if (s.y <= waveY || s.distTraveled >= MONSTER_CONSTANTS.projectileMaxRange) {
      s.active = false;
      state.events.push({ type: 'shot_miss_splash', x: s.x, y: waveY, z: s.z });
      if (monsterCanBeHit) {
        setCallout(state, 'Missed · Reloading 30s', 'warn', 2.0);
      }
    }
  }

  return state.events;
}

export function buildCombatHudSnapshot(
  state: MonsterCombatState,
  boat: BoatState,
): CombatHudSnapshot {
  let incomingFishCount = 0;
  let nearestFishEtaSec: number | null = null;
  for (const f of state.fishes) {
    if (!f.active) continue;
    incomingFishCount++;
    const eta = Math.max(0, f.flightTime - f.elapsed);
    if (nearestFishEtaSec === null || eta < nearestFishEtaSec) {
      nearestFishEtaSec = eta;
    }
  }

  const dist =
    state.phase === 'inactive'
      ? 0
      : Math.hypot(state.monsterX - boat.x, state.monsterZ - boat.z);

  const calloutAlpha =
    state.calloutTimer > 0
      ? Math.min(1, state.calloutTimer / Math.min(0.45, Math.max(0.1, state.calloutDuration * 0.35)))
      : 0;

  return {
    monsterPhase: state.phase,
    monsterHp: state.monsterHp,
    monsterMaxHp: state.monsterMaxHp,
    monsterDistanceMeters: Math.round(dist),
    boatHp: Math.round(state.boatHp),
    boatMaxHp: state.boatMaxHp,
    boatSunk: state.boatSunk,
    ammo: state.ammo,
    reloadRemainingSec: state.reloadTimer,
    reloadDurationSec: MONSTER_CONSTANTS.reloadDuration,
    throwCooldownSec: Math.max(0, state.throwCooldown),
    isWindingUp: state.windupTimer > 0 && state.phase === 'active',
    attackPatternLabel: ATTACK_PATTERN_LABELS[state.windupPattern],
    incomingFishCount,
    nearestFishEtaSec,
    regenActive: state.dodgeRegenTimer > 0 && state.boatHp < state.boatMaxHp && !state.boatSunk,
    dodgedCount: state.dodgedCount,
    hitsTakenCount: state.hitsTakenCount,
    killsCount: state.killsCount,
    calloutText: state.calloutText,
    calloutTone: state.calloutTone,
    calloutAlpha,
    hitVignetteAlpha: Math.min(1, state.hitVignetteTimer / 0.65),
  };
}
