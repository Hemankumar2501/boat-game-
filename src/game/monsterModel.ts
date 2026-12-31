import * as THREE from 'three';
import type { IceCreatureRig } from './iceCreatureLoader';
import { COMBAT_CONFIG } from './combat/combatConfig';
import type { CombatEvent, CombatState } from './combat/combatEngine';
import { sampleWaveHeight } from './waves';

export interface BoatCannonRig {
  root: THREE.Group;
  yawPivot: THREE.Group;
  pitchPivot: THREE.Group;
  barrelGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  statusRingMat: THREE.MeshStandardMaterial;
  aimAtWorld: (worldTarget: THREE.Vector3, boatRoot: THREE.Object3D, dt: number) => void;
  getMuzzleWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  update: (
    ammo: number,
    reloadRatio: number,
    recoil: number,
    visible: boolean,
    time: number,
    chargeRatio?: number,
  ) => void;
  dispose: () => void;
}

export interface MonsterVisualSystem {
  group: THREE.Group;
  monsterRoot: THREE.Group;
  setIceCreatureRig: (rig: IceCreatureRig) => void;
  getMouthWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  update: (
    state: CombatState,
    events: CombatEvent[],
    boatX: number,
    boatY: number,
    boatZ: number,
    time: number,
    dt: number,
    ampScale: number,
    speedScale: number,
    aimHoveredMonster: boolean,
    windDirX?: number,
    windDirZ?: number,
  ) => void;
  dispose: () => void;
}

interface VfxParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  gravity: number;
  drag: number;
  r: number;
  g: number;
  b: number;
  growFactor: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  mat: THREE.MeshBasicMaterial;
}

interface BlastDome {
  group: THREE.Group;
  core: THREE.Mesh;
  shell: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  shellMat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  life: number;
  maxScale: number;
}

interface BlastLight {
  light: THREE.PointLight;
  active: boolean;
  age: number;
  life: number;
  peakIntensity: number;
}

interface DebrisShard {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  age: number;
  life: number;
  baseScale: number;
}

interface ChainedExplosion {
  delay: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  scale: number;
  kind: 'fire_cryo' | 'cryo' | 'final';
}

const MAX_VFX = 620;
const MAX_SHOCKWAVES = 8;
const MAX_BLAST_DOMES = 6;
const MAX_BLAST_LIGHTS = 4;
const MAX_DEBRIS_SHARDS = 64;

function createSoftCircleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.98)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.68, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Giant jagged crystalline Ice Meteor blasted straight out of the Ice Creature's mouth!
 */
function buildIceMeteorGroup(
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();

  const boulderGeo = track(new THREE.IcosahedronGeometry(1.35, 1));
  const pos = boulderGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hash = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    const jitter = 0.78 + (hash - Math.floor(hash)) * 0.44;
    pos.setXYZ(i, x * jitter, y * jitter, z * jitter * 1.15);
  }
  boulderGeo.computeVertexNormals();

  const iceMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 1.15,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );
  g.add(new THREE.Mesh(boulderGeo, iceMat));

  const coreGeo = track(new THREE.SphereGeometry(0.95, 12, 10));
  const coreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
    }),
  );
  g.add(new THREE.Mesh(coreGeo, coreMat));

  const spikeGeo = track(new THREE.ConeGeometry(0.42, 2.2, 5));
  const spikeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.12,
      clearcoat: 1.0,
    }),
  );
  const dirs = [
    [0.85, 0.55, -0.35],
    [-0.9, 0.45, -0.4],
    [0.35, -0.95, -0.4],
    [-0.55, -0.65, 0.55],
    [0.05, 0.95, -0.65],
    [0.82, -0.25, 0.65],
  ];
  for (const [dx, dy, dz] of dirs) {
    const sp = new THREE.Mesh(spikeGeo, spikeMat);
    sp.position.set(dx * 1.15, dy * 1.15, dz * 1.15);
    sp.lookAt(dx * 4, dy * 4, dz * 4);
    sp.rotateX(Math.PI / 2);
    g.add(sp);
  }

  const tailGeo = track(new THREE.ConeGeometry(1.55, 6.2, 14, 1, true));
  tailGeo.rotateX(Math.PI / 2);
  tailGeo.translate(0, 0, -3.2);
  const tailMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  g.add(new THREE.Mesh(tailGeo, tailMat));

  return g;
}

/**
 * Handcrafted brass & cast-iron bow swivel cannon turret matching the classic wooden ship.
 */
export function createBoatCannon(isSoftwareGl: boolean): BoatCannonRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const ironMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x24303c,
      roughness: 0.34,
      metalness: 0.85,
    }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a44d,
      roughness: 0.24,
      metalness: 0.92,
    }),
  );
  const statusRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  const root = new THREE.Group();
  root.position.set(0, 1.12, -1.92);

  const baseGeo = track(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 16));
  const base = new THREE.Mesh(baseGeo, ironMat);
  base.position.y = 0.08;
  base.castShadow = !isSoftwareGl;
  root.add(base);

  const statusRingGeo = track(new THREE.TorusGeometry(0.33, 0.032, 8, 24));
  statusRingGeo.rotateX(Math.PI / 2);
  const statusRing = new THREE.Mesh(statusRingGeo, statusRingMat);
  statusRing.position.y = 0.16;
  root.add(statusRing);

  const yawPivot = new THREE.Group();
  yawPivot.position.y = 0.18;
  root.add(yawPivot);

  const yokeGeo = track(new THREE.CylinderGeometry(0.22, 0.28, 0.22, 12));
  const yoke = new THREE.Mesh(yokeGeo, brassMat);
  yoke.position.y = 0.11;
  yawPivot.add(yoke);

  const bracketGeo = track(new THREE.BoxGeometry(0.08, 0.34, 0.16));
  const bL = new THREE.Mesh(bracketGeo, ironMat);
  bL.position.set(-0.2, 0.3, 0);
  yawPivot.add(bL);
  const bR = new THREE.Mesh(bracketGeo, ironMat);
  bR.position.set(0.2, 0.3, 0);
  yawPivot.add(bR);

  const pitchPivot = new THREE.Group();
  pitchPivot.position.set(0, 0.36, 0);
  yawPivot.add(pitchPivot);

  const barrelGroup = new THREE.Group();
  pitchPivot.add(barrelGroup);

  const barrelGeo = track(new THREE.CylinderGeometry(0.095, 0.145, 1.24, 16));
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, ironMat);
  barrel.position.z = -0.34;
  barrel.castShadow = !isSoftwareGl;
  barrelGroup.add(barrel);

  const bandGeo = track(new THREE.TorusGeometry(0.125, 0.024, 8, 18));
  const bandMid = new THREE.Mesh(bandGeo, brassMat);
  bandMid.position.z = -0.25;
  barrelGroup.add(bandMid);

  const muzzleLipGeo = track(new THREE.TorusGeometry(0.105, 0.028, 10, 18));
  const muzzleLip = new THREE.Mesh(muzzleLipGeo, brassMat);
  muzzleLip.position.z = -0.94;
  barrelGroup.add(muzzleLip);

  const breechGeo = track(new THREE.SphereGeometry(0.145, 12, 10));
  const breech = new THREE.Mesh(breechGeo, brassMat);
  breech.position.z = 0.28;
  barrelGroup.add(breech);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0, -1.04);
  barrelGroup.add(muzzlePoint);

  const flashMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const flashGeo = track(new THREE.ConeGeometry(0.45, 1.85, 10));
  flashGeo.rotateX(-Math.PI / 2);
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.z = -1.78;
  barrelGroup.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffb84d, 0, 28, 1.4);
  muzzleLight.position.set(0, 0.05, -1.4);
  barrelGroup.add(muzzleLight);

  const _localTarget = new THREE.Vector3();
  const _invBoatMat = new THREE.Matrix4();

  return {
    root,
    yawPivot,
    pitchPivot,
    barrelGroup,
    muzzlePoint,
    muzzleFlash,
    muzzleLight,
    statusRingMat,
    aimAtWorld(worldTarget: THREE.Vector3, boatRoot: THREE.Object3D, dt: number) {
      boatRoot.updateMatrixWorld();
      _invBoatMat.copy(boatRoot.matrixWorld).invert();
      _localTarget.copy(worldTarget).applyMatrix4(_invBoatMat);
      const dx = _localTarget.x - root.position.x;
      const dy = _localTarget.y - (root.position.y + yawPivot.position.y + pitchPivot.position.y);
      const dz = _localTarget.z - root.position.z;

      const targetYaw = Math.atan2(-dx, -dz);
      const horiz = Math.max(0.5, Math.hypot(dx, dz));
      const targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -0.18, 0.72);

      const t = 1 - Math.exp(-16 * dt);
      let yawDiff = targetYaw - yawPivot.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      yawPivot.rotation.y += yawDiff * t;
      pitchPivot.rotation.x += (targetPitch - pitchPivot.rotation.x) * t;
    },
    getMuzzleWorldPos(out: THREE.Vector3) {
      muzzlePoint.updateWorldMatrix(true, false);
      return muzzlePoint.getWorldPosition(out);
    },
    update(ammo: number, reloadRatio: number, recoil: number, visible: boolean, time: number, chargeRatio = 0) {
      root.visible = visible;
      if (!visible) return;
      barrelGroup.position.z = recoil * 0.36;
      const flashOp = recoil > 0.68 ? (recoil - 0.68) / 0.32 : 0;
      (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = flashOp * 0.96;
      muzzleFlash.scale.setScalar(0.85 + flashOp * 1.15);
      muzzleLight.intensity = flashOp * 22 + chargeRatio * 9;

      if (chargeRatio > 0.04) {
        statusRingMat.color.setHex(chargeRatio >= 0.95 ? 0xfef08a : 0xfbbf24);
        statusRingMat.emissive.setHex(chargeRatio >= 0.95 ? 0xf59e0b : 0xf97316);
        statusRingMat.emissiveIntensity = 1.6 + chargeRatio * 1.8 + Math.sin(time * 22) * 0.35;
      } else if (ammo > 0) {
        statusRingMat.color.setHex(0x34d399);
        statusRingMat.emissive.setHex(0x10b981);
        statusRingMat.emissiveIntensity = 1.2 + Math.sin(time * 4.5) * 0.35;
      } else {
        const inGoldWindow =
          reloadRatio >= COMBAT_CONFIG.perfectReloadWindowStart &&
          reloadRatio <= COMBAT_CONFIG.perfectReloadWindowEnd;
        const readyGlow = inGoldWindow ? 0xfde047 : reloadRatio > 0.85 ? 0xfbbf24 : 0xef4444;
        statusRingMat.color.setHex(readyGlow);
        statusRingMat.emissive.setHex(readyGlow);
        statusRingMat.emissiveIntensity = inGoldWindow
          ? 2.0 + Math.sin(time * 18) * 0.5
          : 0.45 + 0.4 * Math.sin(time * (2.5 + reloadRatio * 5));
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Full 3D Ice Creature Boss Visuals + Mouth-Blasted Jagged Ice Meteors +
 * AAA Multi-Layer Massive Explosion System.
 */
export function createMonsterVisualSystem(_isSoftwareGl: boolean): MonsterVisualSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const monsterRoot = new THREE.Group();
  monsterRoot.visible = false;
  group.add(monsterRoot);

  const bodyTilt = new THREE.Group();
  monsterRoot.add(bodyTilt);

  // Fallback frost silhouette shown briefly until ice_creature.glb finishes loading
  const fallbackGroup = new THREE.Group();
  bodyTilt.add(fallbackGroup);

  const fbIceMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      clearcoat: 0.9,
    }),
  );
  const fbTorso = new THREE.Mesh(track(new THREE.SphereGeometry(4.2, 16, 12)), fbIceMat);
  fbTorso.scale.set(1.1, 1.35, 1.25);
  fbTorso.position.set(0, 4.5, 0);
  fallbackGroup.add(fbTorso);
  const fbHead = new THREE.Mesh(track(new THREE.ConeGeometry(2.6, 5.2, 6)), fbIceMat);
  fbHead.rotation.x = Math.PI / 2;
  fbHead.position.set(0, 7.2, 4.2);
  fallbackGroup.add(fbHead);
  const fallbackMouthAnchor = new THREE.Object3D();
  fallbackMouthAnchor.position.set(0, 6.8, 6.2);
  bodyTilt.add(fallbackMouthAnchor);

  const fallbackOrbMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const fallbackOrb = new THREE.Mesh(track(new THREE.SphereGeometry(1.0, 12, 10)), fallbackOrbMat);
  fallbackOrb.position.copy(fallbackMouthAnchor.position);
  fallbackOrb.visible = false;
  bodyTilt.add(fallbackOrb);

  let iceRig: IceCreatureRig | null = null;

  const baseRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const baseRingGeo = track(new THREE.RingGeometry(6.8, 9.6, 40));
  baseRingGeo.rotateX(-Math.PI / 2);
  const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
  baseRing.position.set(0, 0.4, 0);
  monsterRoot.add(baseRing);

  // Sleek crisp aim lock ring (also snaps smaller & orange onto mouth weakpoint during meteor windup)
  const lockRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const lockRingGeo = track(new THREE.RingGeometry(4.85, 5.18, 48));
  const lockRing = new THREE.Mesh(lockRingGeo, lockRingMat);
  lockRing.position.set(0, COMBAT_CONFIG.bossCenterHeight, 2.0);
  lockRing.renderOrder = 10;
  monsterRoot.add(lockRing);

  const monsterLight = new THREE.PointLight(0x38bdf8, 8.0, 48, 1.4);
  monsterLight.position.set(0, 7.5, 6.0);
  monsterRoot.add(monsterLight);

  // Giant Jagged Ice Meteor Pool + Pulsing Ice Landing Telegraph Rings
  const meteorMeshes: THREE.Group[] = [];
  const targetOuterRings: THREE.Mesh[] = [];
  const targetInnerRings: THREE.Mesh[] = [];

  const outerRingGeo = track(new THREE.RingGeometry(3.2, 3.85, 36));
  outerRingGeo.rotateX(-Math.PI / 2);
  const innerRingGeo = track(new THREE.RingGeometry(0.15, 3.4, 36));
  innerRingGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < COMBAT_CONFIG.maxActiveMeteors; i++) {
    const mm = buildIceMeteorGroup(track);
    mm.visible = false;
    group.add(mm);
    meteorMeshes.push(mm);

    const oMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const oRing = new THREE.Mesh(outerRingGeo, oMat);
    oRing.visible = false;
    oRing.renderOrder = 6;
    group.add(oRing);
    targetOuterRings.push(oRing);

    const iMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const iRing = new THREE.Mesh(innerRingGeo, iMat);
    iRing.visible = false;
    iRing.renderOrder = 5;
    group.add(iRing);
    targetInnerRings.push(iRing);
  }

  // Player Projectile Tracer Meshes (bow chaser, heavy charged shot, dark-iron broadside balls)
  const shotMeshes: Array<{
    group: THREE.Group;
    core: THREE.Mesh;
    trail: THREE.Mesh;
    ironBall: THREE.Mesh;
  }> = [];
  const shotCoreGeo = track(new THREE.SphereGeometry(0.42, 12, 10));
  const shotCoreMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8d6 }));
  const shotIronGeo = track(new THREE.SphereGeometry(0.38, 10, 8));
  const shotIronMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 }));
  const shotTrailGeo = track(new THREE.CylinderGeometry(0.15, 0.36, 5.6, 8));
  shotTrailGeo.rotateX(Math.PI / 2);
  const shotTrailMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff8c1a,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  for (let i = 0; i < COMBAT_CONFIG.maxActivePlayerProjectiles; i++) {
    const sg = new THREE.Group();
    const core = new THREE.Mesh(shotCoreGeo, shotCoreMat);
    const ironBall = new THREE.Mesh(shotIronGeo, shotIronMat);
    ironBall.visible = false;
    const trail = new THREE.Mesh(shotTrailGeo, shotTrailMat);
    trail.position.z = 2.8;
    sg.add(core);
    sg.add(ironBall);
    sg.add(trail);
    sg.visible = false;
    group.add(sg);
    shotMeshes.push({ group: sg, core, trail, ironBall });
  }

  // AAA Shockwave Rings Pool
  const shockwaveGeo = track(new THREE.RingGeometry(0.75, 1.0, 48));
  shockwaveGeo.rotateX(-Math.PI / 2);
  const shockwaves: ShockwaveRing[] = [];
  for (let i = 0; i < MAX_SHOCKWAVES; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(shockwaveGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 9;
    group.add(mesh);
    shockwaves.push({ mesh, active: false, age: 0, life: 0.7, startScale: 1, endScale: 24, mat });
  }
  let shockCursor = 0;

  // AAA Fireball / Cryo Blast Domes Pool
  const domeCoreGeo = track(new THREE.SphereGeometry(1.0, 18, 14));
  const domeShellGeo = track(new THREE.IcosahedronGeometry(1.28, 2));
  const blastDomes: BlastDome[] = [];
  for (let i = 0; i < MAX_BLAST_DOMES; i++) {
    const dg = new THREE.Group();
    const coreMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const shellMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xff7a18,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const core = new THREE.Mesh(domeCoreGeo, coreMat);
    const shell = new THREE.Mesh(domeShellGeo, shellMat);
    dg.add(core);
    dg.add(shell);
    dg.visible = false;
    dg.renderOrder = 8;
    group.add(dg);
    blastDomes.push({ group: dg, core, shell, coreMat, shellMat, active: false, age: 0, life: 0.65, maxScale: 12 });
  }
  let domeCursor = 0;

  // AAA Dynamic Explosion Point Lights
  const blastLights: BlastLight[] = [];
  for (let i = 0; i < MAX_BLAST_LIGHTS; i++) {
    const light = new THREE.PointLight(0xffb84d, 0, 110, 1.35);
    light.position.set(0, -100, 0);
    group.add(light);
    blastLights.push({ light, active: false, age: 0, life: 0.55, peakIntensity: 80 });
  }
  let lightCursor = 0;

  // AAA Tumbling 3D Ice, Ember & Wooden Splinter Debris Shards Pool
  const shardGeo = track(new THREE.TetrahedronGeometry(0.65, 0));
  const shardMatIce = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.14,
      clearcoat: 1.0,
    }),
  );
  const shardMatEmber = track(new THREE.MeshBasicMaterial({ color: 0xffa940 }));
  const shardMatWood = track(
    new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );
  const debrisShards: DebrisShard[] = [];
  for (let i = 0; i < MAX_DEBRIS_SHARDS; i++) {
    const mesh = new THREE.Mesh(shardGeo, i % 3 === 0 ? shardMatEmber : shardMatIce);
    mesh.visible = false;
    group.add(mesh);
    debrisShards.push({
      mesh,
      active: false,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      age: 0,
      life: 1.4,
      baseScale: 1,
    });
  }
  let shardCursor = 0;

  // Pooled Multi-Color Volumetric Smoke / Ember / Geyser Particle System
  const positions = new Float32Array(MAX_VFX * 3);
  const colors = new Float32Array(MAX_VFX * 3);
  const alphas = new Float32Array(MAX_VFX);
  const sizes = new Float32Array(MAX_VFX);
  const particles: VfxParticle[] = Array.from({ length: MAX_VFX }, () => ({
    active: false,
    x: 0,
    y: -200,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1,
    size: 1,
    gravity: 9.8,
    drag: 1.2,
    r: 1,
    g: 1,
    b: 1,
    growFactor: 1.4,
  }));
  let cursor = 0;

  const vfxGeo = track(new THREE.BufferGeometry());
  vfxGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  vfxGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  vfxGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  vfxGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const vfxTex = track(createSoftCircleTexture());
  const vfxMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      uniforms: {
        uMap: { value: vfxTex },
        uScale: { value: 520.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        attribute float aSize;
        uniform float uScale;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (uScale / max(1.0, -mv.z)), 1.0, 220.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec4 texel = texture2D(uMap, gl_PointCoord);
          float a = texel.a * vAlpha;
          if (a <= 0.01) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
    }),
  );

  const vfxPoints = new THREE.Points(vfxGeo, vfxMat);
  vfxPoints.frustumCulled = false;
  vfxPoints.renderOrder = 7;
  group.add(vfxPoints);

  const chainedQueue: ChainedExplosion[] = [];
  let chainedOriginX = 0;
  let chainedOriginY = 0;
  let chainedOriginZ = 0;

  function emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    gravity: number,
    drag: number,
    r: number,
    g: number,
    b: number,
    growFactor = 1.6,
  ) {
    const p = particles[cursor];
    cursor = (cursor + 1) % MAX_VFX;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size = size;
    p.gravity = gravity;
    p.drag = drag;
    p.r = r;
    p.g = g;
    p.b = b;
    p.growFactor = growFactor;
  }

  function spawnShockwave(x: number, y: number, z: number, startScale: number, endScale: number, life: number, hex: number, tiltX = 0) {
    const sw = shockwaves[shockCursor];
    shockCursor = (shockCursor + 1) % MAX_SHOCKWAVES;
    sw.active = true;
    sw.age = 0;
    sw.life = life;
    sw.startScale = startScale;
    sw.endScale = endScale;
    sw.mesh.visible = true;
    sw.mesh.position.set(x, y, z);
    sw.mesh.rotation.set(tiltX, Math.random() * Math.PI, 0);
    sw.mesh.scale.setScalar(startScale);
    sw.mat.color.setHex(hex);
    sw.mat.opacity = 0.95;
  }

  function spawnBlastDome(x: number, y: number, z: number, maxScale: number, life: number, coreHex: number, shellHex: number) {
    const d = blastDomes[domeCursor];
    domeCursor = (domeCursor + 1) % MAX_BLAST_DOMES;
    d.active = true;
    d.age = 0;
    d.life = life;
    d.maxScale = maxScale;
    d.group.visible = true;
    d.group.position.set(x, y, z);
    d.group.scale.setScalar(0.5);
    d.coreMat.color.setHex(coreHex);
    d.shellMat.color.setHex(shellHex);
    d.coreMat.opacity = 1.0;
    d.shellMat.opacity = 0.92;
  }

  function spawnBlastLight(x: number, y: number, z: number, hex: number, peakIntensity: number, life: number) {
    const bl = blastLights[lightCursor];
    lightCursor = (lightCursor + 1) % MAX_BLAST_LIGHTS;
    bl.active = true;
    bl.age = 0;
    bl.life = life;
    bl.peakIntensity = peakIntensity;
    bl.light.color.setHex(hex);
    bl.light.position.set(x, y, z);
    bl.light.intensity = peakIntensity;
  }

  function spawnShards(
    x: number,
    y: number,
    z: number,
    count: number,
    power: number,
    scaleBase: number,
    mode: 'ice' | 'mixed' | 'wood' = 'mixed',
  ) {
    for (let i = 0; i < count; i++) {
      const sh = debrisShards[shardCursor];
      shardCursor = (shardCursor + 1) % MAX_DEBRIS_SHARDS;
      sh.active = true;
      sh.age = 0;
      sh.life = 1.0 + Math.random() * 1.1;
      sh.baseScale = scaleBase * (0.55 + Math.random() * 1.15);
      sh.mesh.visible = true;
      if (mode === 'wood') {
        sh.mesh.material = i % 3 === 0 ? shardMatIce : shardMatWood;
        sh.mesh.scale.set(sh.baseScale * 1.65, sh.baseScale * 0.28, sh.baseScale * 0.45);
      } else {
        sh.mesh.material = mode === 'ice' || i % 3 !== 0 ? shardMatIce : shardMatEmber;
        sh.mesh.scale.set(sh.baseScale, sh.baseScale * (0.7 + Math.random() * 1.2), sh.baseScale * 0.8);
      }
      sh.mesh.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.95) * power;
      sh.vx = Math.cos(a) * spd;
      sh.vz = Math.sin(a) * spd;
      sh.vy = (0.55 + Math.random() * 1.15) * power * 1.15;
      sh.rx = (Math.random() - 0.5) * 14;
      sh.ry = (Math.random() - 0.5) * 14;
      sh.rz = (Math.random() - 0.5) * 14;
    }
  }

  function spawnSplashPlume(x: number, y: number, z: number, count: number, power: number, sizeMul = 1.0) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.8) * power;
      emit(
        x + Math.cos(a) * 0.9,
        y + 0.4,
        z + Math.sin(a) * 0.9,
        Math.cos(a) * spd,
        (0.95 + Math.random() * 1.25) * power * 1.45,
        Math.sin(a) * spd,
        0.9 + Math.random() * 0.9,
        (1.6 + Math.random() * 2.2) * sizeMul,
        15.5,
        0.9,
        0.88,
        0.96,
        1.0,
        1.9,
      );
    }
  }

  function triggerMegaExplosion(
    x: number,
    y: number,
    z: number,
    scale: number,
    kind: 'fire_cryo' | 'cryo' | 'final',
  ) {
    const isCryo = kind === 'cryo';
    const isFinal = kind === 'final';

    spawnBlastLight(
      x,
      y + 2.5,
      z,
      isCryo ? 0x7dd3fc : 0xffb347,
      isFinal ? 130 : 75 * scale,
      isFinal ? 1.1 : 0.65,
    );

    spawnBlastDome(
      x,
      y,
      z,
      (isFinal ? 15.5 : 8.5) * scale,
      isFinal ? 0.95 : 0.62,
      0xffffff,
      isCryo ? 0x38bdf8 : 0xff6b1a,
    );
    if (!isCryo) {
      spawnBlastDome(x, y + 1.2, z, (isFinal ? 19.0 : 10.5) * scale, isFinal ? 1.25 : 0.85, 0xffe49c, 0x0ea5e9);
    }

    spawnShockwave(x, Math.max(0.45, y - 0.8), z, 1.5, (isFinal ? 58 : 26) * scale, isFinal ? 1.25 : 0.8, isCryo ? 0x7dd3fc : 0xffd166, 0);
    spawnShockwave(x, y + 0.5, z, 1.2, (isFinal ? 44 : 20) * scale, isFinal ? 1.05 : 0.72, 0x38bdf8, isFinal ? 0.35 : 0.22);
    if (isFinal) {
      spawnShockwave(x, y + 1.5, z, 2.0, 66, 1.45, 0xffffff, -0.25);
    }

    spawnShards(
      x,
      y + 0.8,
      z,
      isFinal ? 36 : Math.round(16 * scale),
      (isFinal ? 24 : 15) * Math.min(1.4, scale),
      isFinal ? 1.75 : 1.15,
      isCryo ? 'ice' : 'mixed',
    );

    const smokeCount = isFinal ? 68 : Math.round(32 * scale);
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (2.0 + Math.random() * 14.0) * scale;
      const up = (4.5 + Math.random() * 18.0) * scale;
      const shade = 0.16 + Math.random() * 0.28;
      emit(
        x + (Math.random() - 0.5) * 3.0 * scale,
        y + (Math.random() - 0.5) * 2.5 * scale,
        z + (Math.random() - 0.5) * 3.0 * scale,
        Math.cos(a) * spd,
        up,
        Math.sin(a) * spd,
        1.5 + Math.random() * 1.4,
        (2.8 + Math.random() * 3.4) * scale,
        -2.2,
        1.8,
        isCryo ? 0.72 + Math.random() * 0.24 : shade,
        isCryo ? 0.88 + Math.random() * 0.12 : shade * 0.92,
        isCryo ? 0.98 : shade * 0.96,
        2.6,
      );
    }

    const sparkCount = isFinal ? 65 : Math.round(34 * scale);
    for (let i = 0; i < sparkCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const spd = (7.0 + Math.random() * 24.0) * scale;
      const hotCyan = isCryo || Math.random() > 0.52;
      emit(
        x,
        y,
        z,
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.abs(Math.cos(phi)) * spd + 4.0,
        Math.sin(phi) * Math.sin(theta) * spd,
        0.75 + Math.random() * 0.85,
        (1.3 + Math.random() * 2.1) * scale,
        11.0,
        1.1,
        hotCyan ? 0.45 : 1.0,
        hotCyan ? 0.94 : 0.62 + Math.random() * 0.28,
        hotCyan ? 1.0 : 0.15,
        1.15,
      );
    }

    spawnSplashPlume(x, Math.max(0.2, y - 3.0), z, isFinal ? 52 : Math.round(24 * scale), (isFinal ? 13.5 : 8.5) * scale, isFinal ? 1.6 : 1.15);
  }

  const _shotLook = new THREE.Vector3();
  const _mouthWorld = new THREE.Vector3();
  const _mouthLocal = new THREE.Vector3();
  const _invMonsterMat = new THREE.Matrix4();

  return {
    group,
    monsterRoot,
    setIceCreatureRig(rig: IceCreatureRig) {
      if (iceRig) {
        bodyTilt.remove(iceRig.root);
        iceRig.dispose();
      }
      iceRig = rig;
      fallbackGroup.visible = false;
      fallbackOrb.visible = false;
      bodyTilt.add(rig.root);
    },
    getMouthWorldPos(out: THREE.Vector3) {
      if (iceRig) {
        iceRig.mouthAnchor.updateWorldMatrix(true, false);
        return iceRig.mouthAnchor.getWorldPosition(out);
      }
      fallbackMouthAnchor.updateWorldMatrix(true, false);
      return fallbackMouthAnchor.getWorldPosition(out);
    },
    update(
      state,
      events,
      boatX,
      boatY,
      boatZ,
      time,
      dt,
      ampScale,
      speedScale,
      aimHoveredMonster,
      windDirX = 0.45,
      windDirZ = 0.25,
    ) {
      for (const ev of events) {
        if (ev.type === 'monster_spawn') {
          spawnShockwave(ev.x, ev.y + 0.35, ev.z, 2.0, 32, 1.1, 0x7dd3fc);
          spawnSplashPlume(ev.x, ev.y, ev.z, 54, 11.0, 1.4);
          spawnShards(ev.x, ev.y + 1.5, ev.z, 18, 13.0, 1.2, 'ice');
          spawnBlastLight(ev.x, ev.y + 4.0, ev.z, 0x38bdf8, 42, 0.9);
        } else if (ev.type === 'monster_despawn') {
          spawnShockwave(ev.x, ev.y + 0.5, ev.z, 14.0, 1.5, 1.0, 0x38bdf8);
          spawnSplashPlume(ev.x, ev.y + 0.5, ev.z, 40, 8.2, 1.25);
        } else if (ev.type === 'monster_windup') {
          spawnBlastLight(ev.x, ev.y + 1.5, ev.z, 0x38bdf8, 35, 1.0);
        } else if (ev.type === 'monster_throw') {
          spawnBlastDome(ev.x, ev.y, ev.z, 5.2, 0.4, 0xffffff, 0x38bdf8);
          spawnShockwave(ev.x, ev.y, ev.z, 1.0, 11.0, 0.45, 0x7dd3fc, Math.PI / 2);
          spawnBlastLight(ev.x, ev.y, ev.z, 0x7dd3fc, 55, 0.42);
          for (let i = 0; i < 24; i++) {
            emit(
              ev.x,
              ev.y,
              ev.z,
              (Math.random() - 0.5) * 14,
              (Math.random() - 0.5) * 10 + 3,
              (Math.random() - 0.5) * 14,
              0.55 + Math.random() * 0.4,
              1.4 + Math.random() * 1.4,
              2.5,
              1.5,
              0.68,
              0.92,
              1.0,
              1.8,
            );
          }
        } else if (ev.type === 'fish_splash') {
          triggerMegaExplosion(ev.x, ev.y + 0.5, ev.z, 0.95, 'cryo');
        } else if (ev.type === 'fish_hit_boat') {
          triggerMegaExplosion(ev.x, ev.y + 0.6, ev.z, ev.braced ? 0.85 : 1.15, 'cryo');
          spawnShards(ev.x, ev.y + 1.0, ev.z, ev.braced ? 8 : 14, 10.5, 0.95, 'wood');
        } else if (ev.type === 'cannon_fire') {
          const isCharged = ev.kind === 'charged';
          spawnBlastLight(ev.x, ev.y, ev.z, isCharged ? 0xfde047 : 0xffbe55, isCharged ? 75 : 48, 0.32);
          spawnBlastDome(ev.x + ev.dx * 1.1, ev.y + ev.dy * 1.1, ev.z + ev.dz * 1.1, isCharged ? 4.2 : 2.8, 0.24, 0xffffff, isCharged ? 0xfbbf24 : 0xff8c1a);
          const puffCount = isCharged ? 28 : 20;
          for (let i = 0; i < puffCount; i++) {
            emit(
              ev.x + (Math.random() - 0.5) * 0.5,
              ev.y + (Math.random() - 0.5) * 0.4,
              ev.z + (Math.random() - 0.5) * 0.5,
              ev.dx * (6 + Math.random() * 11) + (Math.random() - 0.5) * 4.5,
              1.5 + Math.random() * 3.5,
              ev.dz * (6 + Math.random() * 11) + (Math.random() - 0.5) * 4.5,
              0.85 + Math.random() * 0.65,
              (isCharged ? 1.9 : 1.55) + Math.random() * 1.3,
              -1.4,
              1.6,
              0.82,
              0.84,
              0.88,
              2.3,
            );
          }
        } else if (ev.type === 'broadside_fire') {
          // 3 staggered gunport muzzle flashes + wind-carried smoke clouds along hull flank
          const ox = ev.x - boatX;
          const oz = ev.z - boatZ;
          const oLen = Math.max(0.01, Math.hypot(ox, oz));
          const dirX = ox / oLen;
          const dirZ = oz / oLen;
          const tanX = -dirZ;
          const tanZ = dirX;
          spawnBlastLight(ev.x, ev.y + 0.6, ev.z, 0xffbe55, 62, 0.34);
          for (let portIdx = -1; portIdx <= 1; portIdx++) {
            const px = ev.x + tanX * portIdx * 2.4;
            const pz = ev.z + tanZ * portIdx * 2.4;
            spawnBlastDome(px + dirX * 0.9, ev.y, pz + dirZ * 0.9, 2.5, 0.2, 0xffffff, 0xff8c1a);
            for (let k = 0; k < 10; k++) {
              emit(
                px,
                ev.y + (Math.random() - 0.5) * 0.4,
                pz,
                dirX * (8 + Math.random() * 12) + (Math.random() - 0.5) * 3.5,
                1.0 + Math.random() * 2.6,
                dirZ * (8 + Math.random() * 12) + (Math.random() - 0.5) * 3.5,
                1.1 + Math.random() * 0.7,
                1.8 + Math.random() * 1.5,
                -1.6,
                1.45,
                0.86,
                0.88,
                0.92,
                2.6,
              );
            }
          }
        } else if (ev.type === 'ram_hit') {
          spawnShockwave(ev.x, ev.y - 0.8, ev.z, 2.0, 26, 0.75, 0xfef08a);
          spawnSplashPlume(ev.x, ev.y - 1.2, ev.z, 42, 12.5, 1.35);
          spawnShards(ev.x, ev.y + 0.8, ev.z, 18, 15.0, 1.25, 'wood');
          spawnBlastLight(ev.x, ev.y + 2.0, ev.z, 0xfde047, 70, 0.55);
        } else if (ev.type === 'drift_boost') {
          spawnShockwave(ev.x, ev.y + 0.35, ev.z, 1.5, 14, 0.55, 0x38bdf8);
          for (let i = 0; i < 18; i++) {
            const a = Math.random() * Math.PI * 2;
            emit(
              ev.x + Math.cos(a) * 2.5,
              ev.y + 0.7,
              ev.z + Math.sin(a) * 2.5,
              Math.cos(a) * 6,
              2.2 + Math.random() * 2.4,
              Math.sin(a) * 6,
              0.45 + Math.random() * 0.25,
              1.1,
              1.5,
              1.4,
              0.5,
              0.94,
              1.0,
              1.5,
            );
          }
        } else if (ev.type === 'resolve_bell_small') {
          spawnShockwave(ev.x, ev.y - 0.6, ev.z, 2.0, 28, 0.68, 0x7dd3fc);
          spawnShockwave(ev.x, ev.y + 0.4, ev.z, 1.5, 22, 0.55, 0xe0f2fe, 0.2);
          spawnBlastLight(ev.x, ev.y + 2.5, ev.z, 0x7dd3fc, 55, 0.55);
          spawnShards(ev.x, ev.y + 1.0, ev.z, 12, 11.0, 0.9, 'ice');
        } else if (ev.type === 'resolve_bell_full') {
          spawnShockwave(ev.x, ev.y - 0.5, ev.z, 2.5, 48, 0.95, 0xe0f2fe);
          spawnShockwave(ev.x, ev.y + 1.5, ev.z, 2.0, 42, 0.85, 0x38bdf8, Math.PI / 2);
          spawnBlastLight(ev.x, ev.y + 5.0, ev.z, 0x7dd3fc, 95, 0.9);
          spawnShards(ev.x, ev.y + 2.0, ev.z, 20, 14.0, 1.1, 'ice');
        } else if (ev.type === 'resolve_bell_impact') {
          triggerMegaExplosion(ev.x, ev.y, ev.z, 1.75, 'cryo');
          spawnShockwave(ev.x, ev.y + 1.0, ev.z, 3.0, 58, 1.15, 0xe0f2fe, 0.3);
          spawnShockwave(ev.x, ev.y + 1.5, ev.z, 3.0, 52, 1.05, 0x38bdf8, -0.35);
          spawnBlastLight(ev.x, ev.y + 4.0, ev.z, 0xe0f2fe, 140, 1.0);
        } else if (ev.type === 'repair_complete') {
          spawnShockwave(boatX, boatY + 0.5, boatZ, 1.5, 16, 0.72, 0x34d399);
          for (let i = 0; i < 20; i++) {
            const ang = (i / 20) * Math.PI * 2;
            emit(
              boatX + Math.cos(ang) * 3.8,
              boatY + 1.2,
              boatZ + Math.sin(ang) * 5.2,
              Math.cos(ang) * 1.4,
              4.2 + Math.random() * 2.5,
              Math.sin(ang) * 1.4,
              0.9 + Math.random() * 0.4,
              1.1,
              -1.1,
              1.2,
              0.25,
              0.96,
              0.68,
              1.2,
            );
          }
        } else if (ev.type === 'monster_hit') {
          const blastScale = ev.weakpoint ? 1.55 : ev.heavy ? 1.35 : ev.damage >= 12 ? 1.05 : 0.78;
          triggerMegaExplosion(ev.x, ev.y, ev.z, blastScale, ev.weakpoint ? 'cryo' : 'fire_cryo');
          if (ev.weakpoint) {
            spawnShockwave(ev.x, ev.y, ev.z, 2.0, 38, 0.85, 0xfde047);
          }
        } else if (ev.type === 'shot_miss_splash') {
          spawnShockwave(ev.x, ev.y + 0.25, ev.z, 1.0, 14.0, 0.7, 0xe0f2fe);
          spawnSplashPlume(ev.x, ev.y, ev.z, 34, 9.2, 1.25);
        } else if (ev.type === 'boss_phase_change') {
          spawnShockwave(ev.x, Math.max(0.5, ev.y - 3.5), ev.z, 2.5, 42, 0.95, 0x38bdf8);
          spawnSplashPlume(ev.x, Math.max(0.2, ev.y - 4.0), ev.z, 38, 10.5, 1.35);
          spawnShards(ev.x, ev.y, ev.z, 16, 12.0, 1.1, 'ice');
        } else if (ev.type === 'boss_dive_start' || ev.type === 'boss_surface') {
          spawnShockwave(ev.x, 0.6, ev.z, 2.0, 34, 0.9, 0x7dd3fc);
          spawnSplashPlume(ev.x, 0.4, ev.z, 44, 12.0, 1.4);
        } else if (ev.type === 'harpoon_shatter') {
          spawnShockwave(ev.x, ev.y, ev.z, 1.2, 24, 0.65, 0xfde047);
          spawnShards(ev.x, ev.y, ev.z, 16, 14.0, 1.15, 'ice');
        } else if (ev.type === 'boss_freed') {
          // Peaceful quiet frost snowfall & golden bell ring — not every boss is killed!
          spawnShockwave(ev.x, 0.8, ev.z, 2.0, 52, 1.45, 0xf4d498);
          spawnBlastLight(ev.x, ev.y, ev.z, 0xe0f2fe, 95, 1.4);
          for (let i = 0; i < 48; i++) {
            emit(
              ev.x + (Math.random() - 0.5) * 18,
              ev.y + Math.random() * 14,
              ev.z + (Math.random() - 0.5) * 18,
              (Math.random() - 0.5) * 3.5,
              -0.8 + Math.random() * 2.2,
              (Math.random() - 0.5) * 3.5,
              2.2 + Math.random() * 1.6,
              1.1 + Math.random() * 1.0,
              0.4,
              0.8,
              0.92,
              0.96,
              1.0,
              1.2,
            );
          }
        } else if (ev.type === 'monster_killed') {
          chainedOriginX = ev.x;
          chainedOriginY = ev.y;
          chainedOriginZ = ev.z;
          triggerMegaExplosion(ev.x, ev.y, ev.z, 1.45, 'fire_cryo');
          chainedQueue.push(
            { delay: 0.22, offsetX: -5.2, offsetY: 2.2, offsetZ: 3.5, scale: 1.05, kind: 'cryo' },
            { delay: 0.46, offsetX: 5.5, offsetY: 1.5, offsetZ: -2.0, scale: 1.25, kind: 'fire_cryo' },
            { delay: 0.74, offsetX: -2.0, offsetY: 4.5, offsetZ: 6.2, scale: 1.35, kind: 'fire_cryo' },
            { delay: 1.08, offsetX: 3.2, offsetY: -0.5, offsetZ: 4.5, scale: 1.15, kind: 'cryo' },
            { delay: 1.45, offsetX: 0, offsetY: 2.6, offsetZ: 1.0, scale: 1.85, kind: 'final' },
          );
        }
      }

      for (let i = chainedQueue.length - 1; i >= 0; i--) {
        const ce = chainedQueue[i];
        ce.delay -= dt;
        if (ce.delay <= 0) {
          chainedQueue.splice(i, 1);
          triggerMegaExplosion(
            chainedOriginX + ce.offsetX,
            chainedOriginY + ce.offsetY,
            chainedOriginZ + ce.offsetZ,
            ce.scale,
            ce.kind,
          );
          state.screenShake = Math.max(state.screenShake, ce.kind === 'final' ? 1.5 : 0.9);
        }
      }

      if (state.repairHolding && state.boatHp < state.boatMaxHp && !state.boatSunk && Math.random() < 0.65) {
        const ang = Math.random() * Math.PI * 2;
        emit(
          boatX + Math.cos(ang) * 3.0,
          boatY + 1.0,
          boatZ + Math.sin(ang) * 5.2,
          (Math.random() - 0.5) * 0.8,
          2.8 + Math.random() * 1.8,
          (Math.random() - 0.5) * 0.8,
          0.85 + Math.random() * 0.45,
          0.8 + Math.random() * 0.55,
          -0.9,
          1.2,
          0.25,
          0.95,
          0.65,
          1.1,
        );
      }

      const monsterVisible = state.phase !== 'inactive';
      monsterRoot.visible = monsterVisible;
      if (monsterVisible) {
        monsterRoot.position.set(state.monsterX, state.monsterY, state.monsterZ);
        monsterRoot.rotation.set(0, state.monsterHeading, 0);

        const isWinding = state.windupTimer > 0 && state.phase === 'active';
        const windupProgress = isWinding
          ? 1 - Math.max(0, state.windupTimer / COMBAT_CONFIG.bossMeteorWindup)
          : 0;

        const staggerTilt = state.staggerTimer > 0 ? -Math.sin(state.staggerTimer * 18) * 0.16 - 0.14 : 0;
        const windupArch = isWinding ? -0.14 * windupProgress : 0;
        const blowLunge = state.throwAnimTimer > 0 ? 0.18 * (state.throwAnimTimer / 0.65) : 0;
        bodyTilt.rotation.x = staggerTilt + windupArch + blowLunge;
        bodyTilt.rotation.z = Math.sin(time * 1.45) * 0.05 + state.deathRoll;
        bodyTilt.rotation.y = Math.sin(time * 0.9) * 0.04;

        if (iceRig) {
          bodyTilt.updateMatrixWorld(true);
          iceRig.mouthAnchor.getWorldPosition(_mouthWorld);
          _invMonsterMat.copy(iceRig.root.matrixWorld).invert();
          _mouthLocal.copy(_mouthWorld).applyMatrix4(_invMonsterMat);

          iceRig.chargeOrb.position.copy(_mouthLocal);
          iceRig.breathCone.position.copy(_mouthLocal);
          iceRig.mouthLight.position.copy(_mouthLocal);

          if (isWinding) {
            iceRig.chargeOrb.visible = true;
            const orbScale = 0.5 + windupProgress * 2.4 + Math.sin(time * 24) * 0.18;
            iceRig.chargeOrb.scale.setScalar(orbScale);
            iceRig.chargeOrb.rotation.set(time * 4, time * 5.2, 0);
            (iceRig.chargeOrb.material as THREE.MeshBasicMaterial).opacity = 0.45 + windupProgress * 0.5;

            iceRig.breathCone.visible = true;
            iceRig.breathCone.scale.setScalar(0.5 + windupProgress * 1.0);
            (iceRig.breathCone.material as THREE.MeshBasicMaterial).opacity = 0.16 + windupProgress * 0.34;
            iceRig.mouthLight.intensity = 22 + windupProgress * 45;

            if (Math.random() < 0.9) {
              const a = Math.random() * Math.PI * 2;
              const r = 3.2 + Math.random() * 2.4;
              emit(
                _mouthWorld.x + Math.cos(a) * r,
                _mouthWorld.y + Math.sin(a) * r * 0.7,
                _mouthWorld.z + (Math.random() - 0.3) * 3.0,
                -Math.cos(a) * r * 2.2,
                -Math.sin(a) * r * 1.6,
                (Math.random() - 0.5) * 2.0,
                0.35 + Math.random() * 0.18,
                0.95 + Math.random() * 0.65,
                0.0,
                0.8,
                0.55,
                0.92,
                1.0,
                0.7,
              );
            }
          } else if (state.throwAnimTimer > 0) {
            const p = state.throwAnimTimer / 0.65;
            iceRig.chargeOrb.visible = false;
            iceRig.breathCone.visible = true;
            iceRig.breathCone.scale.set(1.0 + (1 - p) * 0.8, 1.0 + (1 - p) * 0.8, 1.6);
            (iceRig.breathCone.material as THREE.MeshBasicMaterial).opacity = p * 0.62;
            iceRig.mouthLight.intensity = p * 52;
          } else {
            iceRig.chargeOrb.visible = false;
            iceRig.breathCone.visible = false;
            iceRig.mouthLight.intensity = 6.0 * state.emergeFactor;
          }

          if (state.hitFlashTimer > 0) {
            const f = Math.min(1, state.hitFlashTimer * 3.0);
            for (const bm of iceRig.bodyMaterials) {
              bm.emissive.setRGB(1.0 * f, 0.52 * f, 0.18 * f);
              bm.emissiveIntensity = 1.65 * f + 0.35;
            }
            for (const em of iceRig.eyeMaterials) {
              em.emissive.setHex(0xffffff);
              em.emissiveIntensity = 4.2;
            }
          } else if (isWinding) {
            for (const bm of iceRig.bodyMaterials) {
              bm.emissive.setHex(0x0ea5e9);
              bm.emissiveIntensity = 0.55 + windupProgress * 0.95;
            }
            for (const em of iceRig.eyeMaterials) {
              em.emissive.setHex(0x7dd3fc);
              em.emissiveIntensity = 3.6 + Math.sin(time * 18) * 1.2;
            }
          } else {
            for (const bm of iceRig.bodyMaterials) {
              bm.emissive.setHex(0x0c4a6e);
              bm.emissiveIntensity = 0.42;
            }
            for (const em of iceRig.eyeMaterials) {
              em.emissive.setHex(0x38bdf8);
              em.emissiveIntensity = 2.6;
            }
          }
        } else {
          if (isWinding) {
            fallbackOrb.visible = true;
            fallbackOrb.scale.setScalar(0.6 + windupProgress * 2.2);
            fallbackOrbMat.opacity = 0.5 + windupProgress * 0.45;
          } else {
            fallbackOrb.visible = false;
          }
          if (state.hitFlashTimer > 0) {
            fbIceMat.emissive.setHex(0xff8c1a);
            fbIceMat.emissiveIntensity = 1.8;
          } else {
            fbIceMat.emissive.setHex(0x0c4a6e);
            fbIceMat.emissiveIntensity = 0.65;
          }
        }

        const haloWaveY = sampleWaveHeight(state.monsterX, state.monsterZ, time, ampScale, speedScale);
        baseRing.position.y = haloWaveY - state.monsterY + 0.22;
        const haloPulse = 1 + Math.sin(time * 3.0) * 0.08 + (isWinding ? 0.28 * windupProgress : 0);
        baseRing.scale.setScalar(haloPulse * Math.max(0.2, state.emergeFactor));
        baseRingMat.opacity = (isWinding ? 0.78 : 0.45) * state.emergeFactor;
        baseRingMat.color.setHex(isWinding ? 0x38bdf8 : 0xbae6fd);
        monsterLight.intensity = (isWinding ? 18 : 8) * state.emergeFactor;

        lockRing.lookAt(boatX, boatY + 2.8, boatZ);
        const lockMouthMode = isWinding && state.mouthWorldPos !== null;
        if (lockMouthMode && state.mouthWorldPos) {
          _invMonsterMat.copy(monsterRoot.matrixWorld).invert();
          _mouthLocal.set(state.mouthWorldPos.x, state.mouthWorldPos.y, state.mouthWorldPos.z).applyMatrix4(_invMonsterMat);
          lockRing.position.copy(_mouthLocal);
          lockRing.scale.setScalar(0.56 + Math.sin(time * 20) * 0.05);
          lockRingMat.color.setHex(0xff7a18);
          lockRingMat.opacity += (0.92 - lockRingMat.opacity) * Math.min(1, dt * 16);
        } else {
          lockRing.position.set(0, COMBAT_CONFIG.bossCenterHeight, 2.0);
          lockRing.scale.setScalar(0.78);
          const lockTargetOp = aimHoveredMonster && state.phase === 'active' ? 0.72 : 0.0;
          lockRingMat.opacity += (lockTargetOp - lockRingMat.opacity) * Math.min(1, dt * 14);
          lockRingMat.color.setHex(state.bow.remaining <= 0 ? 0xfde047 : 0x94a3b8);
        }
        lockRing.rotation.z = time * (lockMouthMode ? 1.8 : 0.65);
      }

      for (let i = 0; i < COMBAT_CONFIG.maxActiveMeteors; i++) {
        const f = state.meteors[i];
        const mm = meteorMeshes[i];
        const oRing = targetOuterRings[i];
        const iRing = targetInnerRings[i];

        if (!f.active) {
          mm.visible = false;
          oRing.visible = false;
          iRing.visible = false;
          continue;
        }

        mm.visible = true;
        mm.position.set(f.x, f.y, f.z);
        const u = Math.min(1, f.elapsed / Math.max(0.01, f.flightTime));
        const dx = f.targetX - f.startX;
        const dz = f.targetZ - f.startZ;
        const dyDt = (f.targetY - f.startY + 4 * f.arcHeight * (1 - 2 * u)) / Math.max(0.01, f.flightTime);
        const horizSpeed = Math.hypot(dx, dz) / Math.max(0.01, f.flightTime);
        const yaw = Math.atan2(dx, dz);
        mm.rotation.set(-Math.atan2(dyDt, Math.max(0.5, horizSpeed)), yaw, f.spinAngle * 0.75);

        if (Math.random() < 0.9) {
          emit(
            f.x + (Math.random() - 0.5) * 0.85,
            f.y + (Math.random() - 0.5) * 0.85,
            f.z + (Math.random() - 0.5) * 0.85,
            (Math.random() - 0.5) * 2.5,
            0.8 + Math.random() * 1.4,
            (Math.random() - 0.5) * 2.5,
            0.52 + Math.random() * 0.35,
            1.15 + Math.random() * 0.85,
            2.2,
            1.4,
            Math.random() > 0.35 ? 0.52 : 0.9,
            0.88,
            1.0,
            1.9,
          );
        }

        const ringY = sampleWaveHeight(f.targetX, f.targetZ, time, ampScale, speedScale) + 0.18;
        const eta = Math.max(0, f.flightTime - f.elapsed);
        const urgent = eta <= 0.9;

        oRing.visible = true;
        oRing.position.set(f.targetX, ringY, f.targetZ);
        const oMat = oRing.material as THREE.MeshBasicMaterial;
        oMat.color.setHex(urgent ? 0xff4d4f : 0x38bdf8);
        oMat.opacity = urgent ? 0.88 + Math.sin(time * 24) * 0.12 : 0.78;
        oRing.scale.setScalar(0.95 + Math.sin(time * 9) * 0.06);

        iRing.visible = true;
        iRing.position.set(f.targetX, ringY - 0.02, f.targetZ);
        iRing.scale.setScalar(Math.max(0.08, u));
        const iMat = iRing.material as THREE.MeshBasicMaterial;
        iMat.color.setHex(urgent ? 0xff4d4f : 0x7dd3fc);
        iMat.opacity = 0.22 + 0.36 * u;
      }

      for (let i = 0; i < COMBAT_CONFIG.maxActivePlayerProjectiles; i++) {
        const s = state.shots[i];
        const sm = shotMeshes[i];
        if (!s.active) {
          sm.group.visible = false;
          continue;
        }
        const isBroadside = s.kind === 'broadside';
        const isCharged = s.kind === 'charged';
        sm.group.visible = true;
        sm.group.position.set(s.x, s.y, s.z);
        _shotLook.set(s.x + s.vx, s.y + s.vy, s.z + s.vz);
        sm.group.lookAt(_shotLook);
        sm.core.visible = !isBroadside;
        sm.trail.visible = !isBroadside;
        sm.ironBall.visible = isBroadside;
        sm.group.scale.setScalar(isCharged ? 1.65 : 1.0);

        if (isBroadside) {
          if (Math.random() < 0.72) {
            emit(
              s.x,
              s.y,
              s.z,
              (Math.random() - 0.5) * 1.4,
              0.4 + Math.random() * 0.8,
              (Math.random() - 0.5) * 1.4,
              0.6 + Math.random() * 0.35,
              0.85 + Math.random() * 0.45,
              -0.8,
              1.35,
              0.82,
              0.85,
              0.9,
              2.2,
            );
          }
        } else if (Math.random() < 0.9) {
          emit(
            s.x,
            s.y,
            s.z,
            (Math.random() - 0.5) * 2.0,
            (Math.random() - 0.5) * 2.0,
            (Math.random() - 0.5) * 2.0,
            0.42 + Math.random() * 0.24,
            (isCharged ? 1.55 : 0.95) + Math.random() * 0.45,
            0.0,
            1.2,
            1.0,
            isCharged ? 0.88 : 0.76,
            isCharged ? 0.38 : 0.28,
            1.6,
          );
        }
      }

      for (const sw of shockwaves) {
        if (!sw.active) continue;
        sw.age += dt;
        if (sw.age >= sw.life) {
          sw.active = false;
          sw.mesh.visible = false;
          continue;
        }
        const t = sw.age / sw.life;
        const ease = 1 - (1 - t) ** 3;
        sw.mesh.scale.setScalar(sw.startScale + (sw.endScale - sw.startScale) * ease);
        sw.mat.opacity = (1 - t) * (1 - t) * 0.95;
      }

      for (const d of blastDomes) {
        if (!d.active) continue;
        d.age += dt;
        if (d.age >= d.life) {
          d.active = false;
          d.group.visible = false;
          continue;
        }
        const t = d.age / d.life;
        const ease = 1 - (1 - t) ** 2.6;
        d.group.scale.setScalar(0.5 + d.maxScale * ease);
        d.shell.rotation.y += dt * 1.9;
        d.shell.rotation.x += dt * 1.2;
        d.coreMat.opacity = Math.max(0, 1 - t * 2.1);
        d.shellMat.opacity = Math.max(0, (1 - t) * 0.88);
      }

      for (const bl of blastLights) {
        if (!bl.active) continue;
        bl.age += dt;
        if (bl.age >= bl.life) {
          bl.active = false;
          bl.light.intensity = 0;
          continue;
        }
        const t = bl.age / bl.life;
        bl.light.intensity = bl.peakIntensity * (1 - t) ** 2.2;
      }

      for (const sh of debrisShards) {
        if (!sh.active) continue;
        sh.age += dt;
        if (sh.age >= sh.life) {
          sh.active = false;
          sh.mesh.visible = false;
          continue;
        }
        sh.vy -= 22.0 * dt;
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y += sh.vy * dt;
        sh.mesh.position.z += sh.vz * dt;
        sh.mesh.rotation.x += sh.rx * dt;
        sh.mesh.rotation.y += sh.ry * dt;
        sh.mesh.rotation.z += sh.rz * dt;
        const fadeScale = 1 - Math.max(0, (sh.age / sh.life - 0.65) / 0.35);
        sh.mesh.scale.setScalar(sh.baseScale * Math.max(0.01, fadeScale));
      }

      for (let i = 0; i < MAX_VFX; i++) {
        const p = particles[i];
        if (!p.active) {
          positions[i * 3 + 1] = -200;
          alphas[i] = 0;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          positions[i * 3 + 1] = -200;
          alphas[i] = 0;
          continue;
        }
        p.vy -= p.gravity * dt;
        // Smoke clouds (negative gravity) carry smoothly downwind
        if (p.gravity < 0) {
          p.vx += windDirX * 3.6 * dt;
          p.vz += windDirZ * 3.6 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp;
        p.vz *= damp;

        const lifeRatio = p.age / p.life;
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        colors[i * 3] = p.r;
        colors[i * 3 + 1] = p.g;
        colors[i * 3 + 2] = p.b;
        alphas[i] = Math.sin(Math.min(1, lifeRatio * 5.0) * (Math.PI / 2)) * (1 - lifeRatio) * 0.94;
        sizes[i] = p.size * (1 + lifeRatio * p.growFactor);
      }

      (vfxGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (vfxGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      (vfxGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
      (vfxGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose() {
      iceRig?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
