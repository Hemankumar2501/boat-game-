/**
 * Single source of truth for all Pelagic Phase 1 combat & gunnery tuning.
 * All pure numeric constants live here — tweak feel without touching engine logic.
 */

export const COMBAT_CONFIG = {
  // --- Boss (Hoarfather / Ice Creature) ---
  bossMaxHp: 180,
  bossPreferredRange: 48.0,
  bossMinRange: 30.0,
  bossMaxRange: 66.0,
  bossHitRadius: 7.4,
  bossCenterHeight: 6.2,
  bossMouthMeteorDamage: 20, // meteor hit on ship (8 with Brace)
  bossMeteorInterval: 5.0,
  bossFirstMeteorDelay: 3.0,
  bossMeteorWindup: 1.25,
  bossSpawnDuration: 1.65,
  bossDespawnDuration: 1.35,
  bossDeathDuration: 3.2,
  bossMouthWeakpointBonus: 18, // hitting mouth while charging meteor cancels & staggers!

  // --- Player Hull & Defense ---
  boatMaxHp: 100,
  boatHitRadius: 3.6,
  nearDodgeRadius: 11.5,
  perfectDodgeRadius: 7.5,
  braceDamageMultiplier: 0.4, // Ctrl cuts incoming damage by 60%
  braceSpeedMultiplier: 0.56,
  perfectDodgeSlowMoDuration: 0.25,
  perfectDodgeSlowMoScale: 0.38,

  // --- Broadsides (Q port / E starboard) ---
  broadsideBallsPerVolley: 3,
  broadsideReloadSec: 6.0,
  broadsideDamagePerBall: 8,
  broadsideSpreadDeg: 8.5,
  broadsideSpeed: 76.0,
  broadsideGravity: 9.5,
  broadsideRecoilRoll: 0.52, // impulse applied to rollVel

  // --- Bow Chaser (Left Click / F) ---
  bowReloadSec: 3.5,
  bowBaseDamage: 12,
  bowChargedMaxTime: 1.2,
  bowChargedMinTime: 0.35,
  bowChargedDamageMul: 2.3, // ~28 dmg at full charge + heavy stagger!
  bowSpeed: 98.0,
  bowGravity: 4.5,
  bowMaxRange: 175.0,
  bowRecoilPitch: 0.26,

  // --- Perfect Reload (gold window) ---
  // Progress ratio elapsed within reload duration where pressing the fire key cuts remaining time by 40%
  perfectReloadWindowStart: 0.62,
  perfectReloadWindowEnd: 0.84,
  perfectReloadCutFraction: 0.4,
  perfectReloadMissPenaltySec: 0.5,

  // --- Ramming ---
  ramMinSpeedKnots: 24.0, // > 24 kt = heavy ram damage!
  ramContactRadius: 11.0,
  ramDamageBase: 26,
  ramSelfDamage: 5,
  ramCooldownSec: 3.5,

  // --- Drifting (Shift + hard turn) ---
  driftMinSpeed: 5.5,
  driftMinSteer: 0.35,
  driftChargeTime: 1.4, // seconds of drifting to max mini-boost
  driftBoostDuration: 1.35,
  driftBoostSpeedMul: 1.34,
  driftTurnMul: 1.42,
  driftLateralSlide: 4.8,

  // --- Resolve & Bell Powers (Space) ---
  resolveMax: 100,
  resolveSmallCost: 25,
  resolveNearDodgeGain: 18,
  resolvePerfectDodgeGain: 30,
  resolvePerfectReloadGain: 12,
  resolveChargedHitGain: 10,
  resolveRamGain: 20,
  resolveBroadsideHitGain: 4,
  resolveFullDamage: 38,
  resolveSmallMeteorClearRadius: 24.0,
  resolveFullFreezeFrameSec: 0.4,
  resolveFullOverlaySec: 1.45,
  resolveSilenceBeatSec: 0.42,

  // --- Fenn's Repair (Hold T) ---
  repairHoldDurationSec: 4.0,
  repairHealAmount: 30,
  repairCooldownSec: 45.0,

  // --- Hit-stop / Juice ---
  hitStopHeavySec: 0.08, // 80 ms on charged/ram/mouth-counter hits
  hitStopNormalSec: 0.035,

  // --- Pools ---
  maxActiveMeteors: 8,
  maxActivePlayerProjectiles: 20,
} as const;
