/**
 * Pure TypeScript cutscene playback engine (no Three.js or DOM imports).
 * Guarantees deterministic camera interpolation, wave/hull safety clamping,
 * timed event execution, Hold-Esc-1s skip, and guaranteed `onEnd` execution.
 */

import type {
  CameraSample,
  CineEvent,
  Cutscene,
  CutscenePlayer,
  CutsceneSnapshot,
  EaseKind,
  GameEvent,
  Vec3,
} from './types';

export const SKIP_HOLD_DURATION_SEC = 1.0;
export const LETTERBOX_TRANSITION_SEC = 0.4;
export const TYPEWRITER_CHARS_PER_SEC = 34;

export function createCutscenePlayer(initialSeen: Iterable<string> = []): CutscenePlayer {
  return {
    cutscene: null,
    active: false,
    shotIndex: 0,
    shotTime: 0,
    globalTime: 0,
    paused: false,
    waitingForInput: false,
    skipHoldTimer: 0,
    barProgress: 0,
    gullActive: false,
    silenceActive: false,
    flashAlpha: 0,
    firedShotEventKeys: new Set(),
    onEndExecuted: false,
    pendingCineEvents: [],
    pendingGameEvents: [],
    seenIds: new Set(initialSeen),
  };
}

export function applyEase(t: number, ease: EaseKind = 'inOut'): number {
  const u = Math.max(0, Math.min(1, t));
  switch (ease) {
    case 'linear':
      return u;
    case 'inOut':
      return u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
    case 'outExpo':
      return u >= 1 ? 1 : 1 - 2 ** (-10 * u);
    case 'snap':
      return u >= 0.14 ? 1 : 1 - (1 - u / 0.14) ** 3;
  }
}

export function getTotalDuration(cutscene: Cutscene): number {
  let sum = 0;
  for (const s of cutscene.shots) sum += Math.max(0.01, s.duration);
  return sum;
}

export function getShotStartTime(cutscene: Cutscene, index: number): number {
  let sum = 0;
  const clamped = Math.max(0, Math.min(cutscene.shots.length - 1, index));
  for (let i = 0; i < clamped; i++) {
    sum += Math.max(0.01, cutscene.shots[i].duration);
  }
  return sum;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number, out: Vec3): Vec3 {
  out[0] = lerpNum(a[0], b[0], t);
  out[1] = lerpNum(a[1], b[1], t);
  out[2] = lerpNum(a[2], b[2], t);
  return out;
}

/**
 * Samples relative camera position, lookAt, FOV, shake, and staging metadata
 * at the player's current shot & shotTime with zero allocations when `out` is supplied.
 */
export function sampleCutsceneCamera(player: CutscenePlayer, out?: CameraSample): CameraSample {
  const target: CameraSample = out ?? {
    position: [0, 7, 22],
    lookAt: [0, 3, -8],
    fov: 52,
    shake: 0,
    anchor: 'ship',
    overlay: 'none',
    memoryStage: undefined,
    shipRollBias: 0,
  };
  const cs = player.cutscene;
  if (!cs || cs.shots.length === 0) return target;

  const shot = cs.shots[Math.max(0, Math.min(cs.shots.length - 1, player.shotIndex))];
  const rawU = shot.duration > 0 ? Math.min(1, Math.max(0, player.shotTime / shot.duration)) : 1;
  const t = applyEase(rawU, shot.camera.ease ?? 'inOut');

  lerpVec3(shot.camera.from, shot.camera.to, t, target.position);
  lerpVec3(shot.camera.lookFrom, shot.camera.lookTo, t, target.lookAt);
  const [fovA, fovB] = shot.camera.fov ?? [52, 52];
  target.fov = lerpNum(fovA, fovB, t);
  target.shake = shot.camera.shake ?? 0;
  target.anchor = shot.camera.anchor;
  target.overlay = shot.overlay ?? 'none';
  target.memoryStage = shot.memoryStage;
  target.shipRollBias = shot.shipRollBias ?? 0;
  return target;
}

export interface ShipBounds {
  halfWidth: number;
  halfLength: number;
  minY: number;
  maxY: number;
}

export const DEFAULT_SHIP_BOUNDS: ShipBounds = {
  halfWidth: 3.8,
  halfLength: 10.2,
  minY: -0.5,
  maxY: 11.2,
};

/**
 * Guarantees a cutscene camera NEVER clips beneath the ocean wave surface
 * or inside the player ship's hull/rigging bounding box.
 */
export function clampCameraSafe(
  camX: number,
  camY: number,
  camZ: number,
  waveHeightAtCam: number,
  shipX: number,
  shipY: number,
  shipZ: number,
  shipHeadingRad: number,
  out: Vec3,
  bounds: ShipBounds = DEFAULT_SHIP_BOUNDS,
): Vec3 {
  // 1. Keep camera strictly above waves
  let x = camX;
  let y = Math.max(camY, waveHeightAtCam + 1.45);
  let z = camZ;

  // 2. Transform into ship local XZ frame to prevent hull/deck clipping
  const dx = x - shipX;
  const dz = z - shipZ;
  const cosH = Math.cos(shipHeadingRad);
  const sinH = Math.sin(shipHeadingRad);
  // Inverse Y rotation matching Three.js boatRoot.rotation.y = heading
  const localX = dx * cosH - dz * sinH;
  const localZ = dx * sinH + dz * cosH;
  const localY = y - shipY;

  if (
    localY >= bounds.minY &&
    localY <= bounds.maxY &&
    Math.abs(localX) < bounds.halfWidth &&
    Math.abs(localZ) < bounds.halfLength
  ) {
    const pushX = bounds.halfWidth - Math.abs(localX);
    const pushZ = bounds.halfLength - Math.abs(localZ);
    const pushY = bounds.maxY - localY;

    let adjLocalX = localX;
    let adjLocalZ = localZ;
    let adjY = y;

    if (pushY < pushX && pushY < pushZ) {
      adjY = shipY + bounds.maxY + 0.35;
    } else if (pushX <= pushZ) {
      adjLocalX = (localX >= 0 ? 1 : -1) * (bounds.halfWidth + 0.35);
    } else {
      adjLocalZ = (localZ >= 0 ? 1 : -1) * (bounds.halfLength + 0.35);
    }

    // Rotate back to world XZ
    x = shipX + adjLocalX * cosH + adjLocalZ * sinH;
    z = shipZ - adjLocalX * sinH + adjLocalZ * cosH;
    y = Math.max(adjY, waveHeightAtCam + 1.45);
  }

  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

function fireDueEventsForCurrentShot(player: CutscenePlayer): void {
  const cs = player.cutscene;
  if (!cs) return;
  const shot = cs.shots[player.shotIndex];
  if (!shot || !shot.events) return;

  for (let i = 0; i < shot.events.length; i++) {
    const ev = shot.events[i];
    const key = `${player.shotIndex}:${i}`;
    if (!player.firedShotEventKeys.has(key) && player.shotTime >= ev.at) {
      player.firedShotEventKeys.add(key);
      player.pendingCineEvents.push(ev);
      if (ev.type === 'gull_steal') {
        player.gullActive = true;
      } else if (ev.type === 'silence') {
        player.silenceActive = Boolean(ev.data);
      } else if (ev.type === 'vfx' && (ev.data as { flash?: boolean } | undefined)?.flash) {
        player.flashAlpha = 0.85;
      }
    }
  }
}

function runOnEndOnce(player: CutscenePlayer): void {
  const cs = player.cutscene;
  if (!cs || player.onEndExecuted) return;
  player.onEndExecuted = true;
  player.seenIds.add(cs.id);
  for (const ge of cs.onEnd) {
    player.pendingGameEvents.push(ge);
  }
  player.active = false;
  player.paused = false;
  player.waitingForInput = false;
  player.skipHoldTimer = 0;
  player.gullActive = false;
  player.silenceActive = false;
}

export function startCutscene(
  player: CutscenePlayer,
  cutscene: Cutscene,
  startShotIndex = 0,
): void {
  const idx = Math.max(0, Math.min(Math.max(0, cutscene.shots.length - 1), startShotIndex));
  player.cutscene = cutscene;
  player.active = true;
  player.shotIndex = idx;
  player.shotTime = 0;
  player.globalTime = getShotStartTime(cutscene, idx);
  player.paused = false;
  player.waitingForInput = false;
  player.skipHoldTimer = 0;
  player.barProgress = 0;
  player.gullActive = false;
  player.silenceActive = false;
  player.flashAlpha = 0;
  player.firedShotEventKeys.clear();
  player.onEndExecuted = false;
  player.pendingCineEvents.length = 0;
  player.pendingGameEvents.length = 0;

  if (cutscene.shots.length === 0) {
    runOnEndOnce(player);
    return;
  }
  fireDueEventsForCurrentShot(player);
}

/**
 * Skips immediately and GUARANTEES every `onEnd` event executes exactly once.
 */
export function skipCutscene(player: CutscenePlayer): GameEvent[] {
  if (!player.cutscene || !player.active) return [];
  runOnEndOnce(player);
  return drainGameEvents(player);
}

export function updateSkipHold(player: CutscenePlayer, holdingEsc: boolean, dt: number): boolean {
  if (!player.active || !player.cutscene) {
    player.skipHoldTimer = 0;
    return false;
  }
  if (!holdingEsc) {
    player.skipHoldTimer = Math.max(0, player.skipHoldTimer - dt * 2.5);
    return false;
  }
  player.skipHoldTimer = Math.min(SKIP_HOLD_DURATION_SEC, player.skipHoldTimer + dt);
  if (player.skipHoldTimer >= SKIP_HOLD_DURATION_SEC) {
    runOnEndOnce(player);
    return true;
  }
  return false;
}

export function jumpToShot(player: CutscenePlayer, index: number): void {
  const cs = player.cutscene;
  if (!cs || cs.shots.length === 0) return;
  const clamped = Math.max(0, Math.min(cs.shots.length - 1, index));
  player.shotIndex = clamped;
  player.shotTime = 0;
  player.globalTime = getShotStartTime(cs, clamped);
  player.waitingForInput = false;
  player.gullActive = false;
  player.silenceActive = false;
  player.flashAlpha = 0;
  player.firedShotEventKeys.clear();
  fireDueEventsForCurrentShot(player);
}

export function seekCutsceneTime(player: CutscenePlayer, targetGlobalTime: number): void {
  const cs = player.cutscene;
  if (!cs || cs.shots.length === 0) return;
  const total = getTotalDuration(cs);
  const clamped = Math.max(0, Math.min(total - 0.001, targetGlobalTime));
  let acc = 0;
  let foundIdx = cs.shots.length - 1;
  let localTime = 0;
  for (let i = 0; i < cs.shots.length; i++) {
    const dur = Math.max(0.01, cs.shots[i].duration);
    if (clamped < acc + dur || i === cs.shots.length - 1) {
      foundIdx = i;
      localTime = Math.max(0, clamped - acc);
      break;
    }
    acc += dur;
  }
  player.shotIndex = foundIdx;
  player.shotTime = localTime;
  player.globalTime = clamped;
  player.waitingForInput = false;
  player.gullActive = false;
  player.silenceActive = false;
  player.firedShotEventKeys.clear();
  // Re-evaluate past state flags on the target shot without blasting audio
  const shot = cs.shots[foundIdx];
  if (shot?.events) {
    for (let i = 0; i < shot.events.length; i++) {
      const ev = shot.events[i];
      if (localTime >= ev.at) {
        player.firedShotEventKeys.add(`${foundIdx}:${i}`);
        if (ev.type === 'gull_steal') player.gullActive = true;
        if (ev.type === 'silence') player.silenceActive = Boolean(ev.data);
      }
    }
  }
}

export function advanceCutsceneShot(player: CutscenePlayer): void {
  const cs = player.cutscene;
  if (!cs || !player.active) return;
  const shot = cs.shots[player.shotIndex];
  if (shot?.line) {
    const fullLen = shot.line.text.length;
    const shown = Math.floor(player.shotTime * TYPEWRITER_CHARS_PER_SEC);
    if (shown < fullLen) {
      // First click/Enter completes typewriter line immediately
      player.shotTime = Math.max(player.shotTime, fullLen / TYPEWRITER_CHARS_PER_SEC + 0.05);
      return;
    }
  }

  if (player.shotIndex + 1 < cs.shots.length) {
    jumpToShot(player, player.shotIndex + 1);
  } else {
    runOnEndOnce(player);
  }
}

export function stepCutscene(player: CutscenePlayer, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  player.flashAlpha = Math.max(0, player.flashAlpha - dt * 2.4);

  if (!player.active || !player.cutscene) {
    player.barProgress = Math.max(0, player.barProgress - dt / LETTERBOX_TRANSITION_SEC);
    return;
  }

  player.barProgress = Math.min(1, player.barProgress + dt / LETTERBOX_TRANSITION_SEC);
  if (player.paused) return;

  const cs = player.cutscene;
  const shot = cs.shots[player.shotIndex];
  if (!shot) {
    runOnEndOnce(player);
    return;
  }

  if (!player.waitingForInput) {
    player.shotTime += dt;
    player.globalTime = getShotStartTime(cs, player.shotIndex) + Math.min(shot.duration, player.shotTime);
  }

  fireDueEventsForCurrentShot(player);

  if (player.shotTime >= shot.duration) {
    if (shot.waitForInput) {
      player.shotTime = shot.duration;
      player.waitingForInput = true;
    } else if (player.shotIndex + 1 < cs.shots.length) {
      jumpToShot(player, player.shotIndex + 1);
    } else {
      runOnEndOnce(player);
    }
  }
}

export function drainCineEvents(player: CutscenePlayer): CineEvent[] {
  if (player.pendingCineEvents.length === 0) return [];
  const copy = player.pendingCineEvents.slice();
  player.pendingCineEvents.length = 0;
  return copy;
}

export function drainGameEvents(player: CutscenePlayer): GameEvent[] {
  if (player.pendingGameEvents.length === 0) return [];
  const copy = player.pendingGameEvents.slice();
  player.pendingGameEvents.length = 0;
  return copy;
}

export function buildCutsceneSnapshot(player: CutscenePlayer): CutsceneSnapshot {
  const cs = player.cutscene;
  const active = player.active && cs !== null;
  const shot = active ? cs.shots[Math.max(0, Math.min(cs.shots.length - 1, player.shotIndex))] : undefined;
  const total = cs ? getTotalDuration(cs) : 0;
  const line = shot?.line ?? null;
  const fullLen = line ? line.text.length : 0;
  const visibleChars = line ? Math.min(fullLen, Math.floor(player.shotTime * TYPEWRITER_CHARS_PER_SEC)) : 0;

  return {
    active,
    cutsceneId: cs?.id ?? null,
    cutsceneTitle: cs?.title ?? '',
    shotIndex: player.shotIndex,
    shotCount: cs?.shots.length ?? 0,
    shotId: shot?.id ?? '',
    shotLabel: shot?.label ?? '',
    shotTime: player.shotTime,
    shotDuration: shot?.duration ?? 0,
    globalTime: player.globalTime,
    totalDuration: total,
    paused: player.paused,
    waitingForInput: player.waitingForInput,
    skipHoldProgress: Math.min(1, player.skipHoldTimer / SKIP_HOLD_DURATION_SEC),
    overlay: shot?.overlay ?? 'none',
    memoryStage: shot?.memoryStage,
    line,
    visibleChars,
    lineComplete: !line || visibleChars >= fullLen,
    gullActive: player.gullActive,
    silenceActive: player.silenceActive,
    flashAlpha: player.flashAlpha,
    barProgress: player.barProgress,
  };
}
