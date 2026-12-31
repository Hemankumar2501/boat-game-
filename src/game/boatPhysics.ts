import type { BoatInput, BoatState, HudSnapshot, SeaPreset, WeatherEffects } from './types';
import { COMBAT_CONFIG } from './combat/combatConfig';
import { sampleWaveHeight } from './waves';

export const BOAT_CONSTANTS = {
  maxForwardSpeed: 15.5, // m/s (~30 knots)
  boostSpeedMultiplier: 1.38, // ~41 knots
  maxReverseSpeed: 4.8,
  accelForce: 6.8, // m/s^2 at full throttle
  reverseForce: 5.2,
  waterDragLinear: 0.34,
  waterDragQuad: 0.018,
  maxYawRate: 0.86, // rad/s at optimal speed
  yawTurnResponse: 4.2,
  rudderMaxAngle: 0.48,
  bowOffset: 2.85,
  sternOffset: -2.65,
  beamHalf: 1.15,
  heaveStiffness: 26.0,
  heaveDamping: 5.8,
  pitchStiffness: 24.0,
  pitchDamping: 5.2,
  rollStiffness: 20.0,
  rollDamping: 4.6,
  draftOffset: 0.14, // slightly nestled into water surface
};

export function createInitialBoatState(): BoatState {
  return {
    x: 0,
    y: 0,
    z: 0,
    heading: 0, // facing -Z (North)
    speed: 0,
    yawRate: 0,
    throttleActual: 0,
    rudderAngle: 0,
    pitch: 0,
    roll: 0,
    heaveVel: 0,
    pitchVel: 0,
    rollVel: 0,
    propAngle: 0,
    distanceMeters: 0,
    waveImpact: 0,
    drifting: false,
    driftCharge: 0,
    driftBoostTimer: 0,
    driftDir: 0,
    bracing: false,
  };
}

/**
 * Advances boat kinematics, rudder turning, wave-slope surfing, wind leeway/heel,
 * and 4-point spring-damper buoyancy physics over a clamped timestep `dt`.
 */
export function stepBoatPhysics(
  state: BoatState,
  input: BoatInput,
  time: number,
  rawDt: number,
  preset: SeaPreset,
  weather?: WeatherEffects,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return;

  const targetThrottle = Math.max(-1, Math.min(1, input.throttle));
  const targetSteer = Math.max(-1, Math.min(1, input.steer));
  const isBracing = Boolean(input.brace);
  state.bracing = isBracing;

  // Drift: Shift + hard turn at speed slides the stern and charges a mini-boost on release
  const wantsDrift =
    !isBracing &&
    input.boost &&
    Math.abs(targetSteer) >= COMBAT_CONFIG.driftMinSteer &&
    state.speed >= COMBAT_CONFIG.driftMinSpeed;
  if (wantsDrift) {
    state.drifting = true;
    state.driftDir = Math.sign(targetSteer);
    state.driftCharge = Math.min(1, state.driftCharge + dt / COMBAT_CONFIG.driftChargeTime);
  } else {
    if (state.drifting && state.driftCharge >= 0.35) {
      state.driftBoostTimer = COMBAT_CONFIG.driftBoostDuration * (0.5 + 0.5 * state.driftCharge);
    }
    state.drifting = false;
    state.driftCharge = Math.max(0, state.driftCharge - dt * 2.5);
  }
  state.driftBoostTimer = Math.max(0, state.driftBoostTimer - dt);

  const boostMul = isBracing
    ? COMBAT_CONFIG.braceSpeedMultiplier
    : state.driftBoostTimer > 0
      ? BOAT_CONSTANTS.boostSpeedMultiplier * COMBAT_CONFIG.driftBoostSpeedMul * 0.92
      : input.boost && targetThrottle > 0.1
        ? BOAT_CONSTANTS.boostSpeedMultiplier
        : 1.0;

  // Heading basis vectors (heading 0 faces -Z)
  const preSinH = Math.sin(state.heading);
  const preCosH = Math.cos(state.heading);
  const preFwdX = -preSinH;
  const preFwdZ = -preCosH;
  const preRightX = preCosH;
  const preRightZ = -preSinH;

  // Resolve wind components in boat frame if weather is active
  let windAlong = 0; // + = tailwind pushing boat faster, - = headwind resisting boat
  let windCross = 0; // + = blowing port -> starboard
  let windStrengthNorm = 0;
  if (weather) {
    windStrengthNorm = Math.min(1.6, weather.windSpeedKnots / 25.0);
    windAlong = weather.windDirX * preFwdX + weather.windDirZ * preFwdZ;
    windCross = weather.windDirX * preRightX + weather.windDirZ * preRightZ;
  }

  // Smooth throttle lever & rudder response
  const throttleRate = Math.abs(targetThrottle) > 0.01 ? 2.6 : 1.8;
  state.throttleActual += (targetThrottle - state.throttleActual) * (1 - Math.exp(-throttleRate * dt));

  const targetRudder = -targetSteer * BOAT_CONSTANTS.rudderMaxAngle;
  state.rudderAngle += (targetRudder - state.rudderAngle) * (1 - Math.exp(-7.5 * dt));

  // Propulsion force & hydrodynamic drag
  let thrust = 0;
  if (state.throttleActual >= 0) {
    thrust = state.throttleActual * BOAT_CONSTANTS.accelForce * boostMul;
  } else {
    thrust = state.throttleActual * BOAT_CONSTANTS.reverseForce;
  }

  // Headwind pushes back; tailwind accelerates you gently
  const windAxialForce = weather ? windAlong * windStrengthNorm * 2.15 : 0;

  const drag =
    BOAT_CONSTANTS.waterDragLinear * state.speed +
    BOAT_CONSTANTS.waterDragQuad * state.speed * Math.abs(state.speed);

  // Subtle surfing push along the wave pitch slope
  const slopeAssist = -Math.sin(state.pitch) * 1.45;

  const netAccel = thrust - drag + slopeAssist + windAxialForce;
  state.speed += netAccel * dt;

  const maxFwd = BOAT_CONSTANTS.maxForwardSpeed * boostMul + (weather ? windAlong * windStrengthNorm * 1.6 : 0);
  if (state.speed > maxFwd) {
    state.speed += (maxFwd - state.speed) * (1 - Math.exp(-4.0 * dt));
  }
  if (state.speed < -BOAT_CONSTANTS.maxReverseSpeed) {
    state.speed = -BOAT_CONSTANTS.maxReverseSpeed;
  }

  // Stop tiny residual drift when idle in calm weather
  const calmEnough = !weather || weather.windSpeedKnots < 10;
  if (
    calmEnough &&
    Math.abs(targetThrottle) < 0.01 &&
    Math.abs(state.throttleActual) < 0.01 &&
    Math.abs(state.speed) < 0.04
  ) {
    state.speed = 0;
  }

  // Turning effectiveness: responsive even at low speeds (thruster assist),
  // peaks in cruising range, gently reverses when backing astern.
  const absSpeed = Math.abs(state.speed);
  const speedAuthority = 0.28 + 0.72 * Math.min(1, absSpeed / 6.0);
  const directionSign = state.speed >= -0.15 ? 1 : -1;

  // Crosswind weathercock torque & subtle storm gust yaw turbulence
  const weathercock = weather ? -windCross * windStrengthNorm * 0.07 : 0;
  const gustTorque =
    weather && weather.turnTurbulence > 0.01
      ? Math.sin(weather.gustPhase * 1.9) * weather.turnTurbulence * windStrengthNorm * 0.35
      : 0;

  const targetYawRate =
    -targetSteer *
      BOAT_CONSTANTS.maxYawRate *
      (state.drifting ? COMBAT_CONFIG.driftTurnMul : 1.0) *
      speedAuthority *
      directionSign +
    weathercock +
    gustTorque;
  state.yawRate += (targetYawRate - state.yawRate) * (1 - Math.exp(-BOAT_CONSTANTS.yawTurnResponse * dt));
  state.heading = normalizeAngle(state.heading + state.yawRate * dt);

  // World-space movement (heading 0 faces -Z) + drift stern slide + wind leeway lateral drift
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const forwardX = -sinH;
  const forwardZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  const prevX = state.x;
  const prevZ = state.z;
  state.x += forwardX * state.speed * dt;
  state.z += forwardZ * state.speed * dt;

  if (state.drifting) {
    // Stern kicks outward opposite the turn direction for juicy maritime drift arc
    const slideSpeed = -state.driftDir * COMBAT_CONFIG.driftLateralSlide * Math.min(1, state.speed / 12);
    state.x += rightX * slideSpeed * dt;
    state.z += rightZ * slideSpeed * dt;
  }

  if (weather && weather.driftFactor > 0.01) {
    const windSpeedMs = weather.windSpeedKnots * 0.5144;
    const leewaySpeed = windCross * windSpeedMs * weather.driftFactor * 0.28;
    state.x += rightX * leewaySpeed * dt;
    state.z += rightZ * leewaySpeed * dt;
  }

  const dx = state.x - prevX;
  const dz = state.z - prevZ;
  state.distanceMeters += Math.hypot(dx, dz);

  // Propeller spin animation
  state.propAngle += (state.speed * 2.2 + state.throttleActual * 8.0) * dt;

  // 4-point wave height sampling around hull footprint
  const amp = preset.amplitudeScale;
  const spd = preset.speedScale;

  const hBow = sampleWaveHeight(
    state.x + forwardX * BOAT_CONSTANTS.bowOffset,
    state.z + forwardZ * BOAT_CONSTANTS.bowOffset,
    time,
    amp,
    spd,
  );
  const hStern = sampleWaveHeight(
    state.x + forwardX * BOAT_CONSTANTS.sternOffset,
    state.z + forwardZ * BOAT_CONSTANTS.sternOffset,
    time,
    amp,
    spd,
  );
  const hPort = sampleWaveHeight(
    state.x - rightX * BOAT_CONSTANTS.beamHalf,
    state.z - rightZ * BOAT_CONSTANTS.beamHalf,
    time,
    amp,
    spd,
  );
  const hStarboard = sampleWaveHeight(
    state.x + rightX * BOAT_CONSTANTS.beamHalf,
    state.z + rightZ * BOAT_CONSTANTS.beamHalf,
    time,
    amp,
    spd,
  );

  const avgHeight = (hBow + hStern + hPort + hStarboard) * 0.25;
  const targetY = avgHeight + BOAT_CONSTANTS.draftOffset;

  // Hydrodynamic planing bow-lift when accelerating fast
  const planingLift = Math.max(0, state.speed) * 0.011;
  const bowSquatLift = Math.max(0, state.speed / BOAT_CONSTANTS.maxForwardSpeed) * 0.068;

  const waveLengthSpan = BOAT_CONSTANTS.bowOffset - BOAT_CONSTANTS.sternOffset;
  const targetPitch = Math.atan2(hBow - hStern, waveLengthSpan) * 0.85 + bowSquatLift;

  // Bank inward gently when carving a turn + heel slightly away from strong crosswinds
  const turnBank = -state.yawRate * Math.min(1, absSpeed / 11.0) * 0.16;
  const windHeel = weather ? -windCross * windStrengthNorm * 0.11 : 0;
  const stormBuffet =
    weather && weather.rainIntensity > 0.3
      ? Math.sin(weather.gustPhase * 2.7) * 0.028 * weather.rainIntensity
      : 0;
  const targetRoll =
    Math.atan2(hStarboard - hPort, BOAT_CONSTANTS.beamHalf * 2) * 0.78 +
    turnBank +
    windHeel +
    stormBuffet;

  // Second-order spring-damper integration for organic buoyant weight
  const heaveAccel =
    (targetY + planingLift - state.y) * BOAT_CONSTANTS.heaveStiffness -
    state.heaveVel * BOAT_CONSTANTS.heaveDamping;
  state.heaveVel += heaveAccel * dt;
  state.y += state.heaveVel * dt;

  const pitchAccel =
    (targetPitch - state.pitch) * BOAT_CONSTANTS.pitchStiffness -
    state.pitchVel * BOAT_CONSTANTS.pitchDamping;
  state.pitchVel += pitchAccel * dt;
  state.pitch += state.pitchVel * dt;

  const rollAccel =
    (targetRoll - state.roll) * BOAT_CONSTANTS.rollStiffness -
    state.rollVel * BOAT_CONSTANTS.rollDamping;
  state.rollVel += rollAccel * dt;
  state.roll += state.rollVel * dt;

  // Detect bow slamming / crest impact for extra spray burst
  const downwardPlunge = Math.max(0, -state.heaveVel) * Math.max(0, state.speed / 12.0);
  state.waveImpact = Math.max(
    state.waveImpact * Math.exp(-5.0 * dt),
    Math.min(1, downwardPlunge * 0.35),
  );
}

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Converts internal heading (0 = North/-Z, CCW positive) into compass bearing 0..359°
 * where North = 0°, East = 90°, South = 180°, West = 270°.
 */
export function headingToCompassDegrees(headingRad: number): number {
  const deg = ((-headingRad * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function degreesToCardinal(deg: number): string {
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return CARDINALS[idx];
}

export function computeHudSnapshot(
  state: BoatState,
  boostActive: boolean,
  windKnots = 6,
  windDeg = 35,
  weatherLabel = 'Clear',
  visibilityMeters = 2400,
): HudSnapshot {
  const speedKnots = Math.abs(state.speed) * 1.94384;
  const headingDeg = headingToCompassDegrees(state.heading);
  const cardinal = degreesToCardinal(headingDeg);
  const distanceNm = state.distanceMeters / 1852;
  return {
    speedKnots,
    headingDeg,
    cardinal,
    distanceNm,
    throttlePct: Math.round(state.throttleActual * 100),
    boostActive: boostActive && state.speed > 2,
    windKnots,
    windDeg,
    weatherLabel,
    visibilityMeters,
    isFogOrStorm: visibilityMeters < 600,
  };
}
