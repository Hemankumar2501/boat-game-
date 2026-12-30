import * as THREE from 'three';
import { sampleWaveHeight } from './waves';

export interface RainSystem {
  group: THREE.Group;
  update: (
    boatX: number,
    boatY: number,
    boatZ: number,
    time: number,
    dt: number,
    rainIntensity: number,
    windDirX: number,
    windDirZ: number,
    windSpeedKnots: number,
    ampScale: number,
    speedScale: number,
    tintHex: string,
  ) => void;
  dispose: () => void;
}

const STREAK_COUNT = 950;
const SPLASH_COUNT = 140;
const BOX_XZ = 48;
const BOX_Y = 24;

/**
 * Zero-GC 3D diagonal rain streak field (`LineSegments`) + ocean surface rain
 * splash droplets (`Points`) wrapped seamlessly around the boat.
 * Streak tilt & speed dynamically follow live wind vector and gust strength.
 */
export function createRainSystem(isSoftwareGl: boolean): RainSystem {
  const group = new THREE.Group();
  const activeStreaks = isSoftwareGl ? 520 : STREAK_COUNT;

  // Store local particle offsets relative to boat XZ so rain stays dense everywhere endlessly
  const offsets = new Float32Array(activeStreaks * 3);
  const speedMults = new Float32Array(activeStreaks);
  const linePositions = new Float32Array(activeStreaks * 6); // 2 vertices per streak

  let seed = 7731;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < activeStreaks; i++) {
    offsets[i * 3] = (rand() - 0.5) * BOX_XZ;
    offsets[i * 3 + 1] = rand() * BOX_Y;
    offsets[i * 3 + 2] = (rand() - 0.5) * BOX_XZ;
    speedMults[i] = 0.85 + rand() * 0.35;
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));

  const lineMat = new THREE.LineBasicMaterial({
    color: 0xd9e8f5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const rainLines = new THREE.LineSegments(lineGeo, lineMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // Subtle surface splash rings / droplets skipping on waves around the boat
  const splashPos = new Float32Array(SPLASH_COUNT * 3);
  const splashLife = new Float32Array(SPLASH_COUNT);
  const splashDur = new Float32Array(SPLASH_COUNT);

  const splashCanvas = document.createElement('canvas');
  splashCanvas.width = 32;
  splashCanvas.height = 32;
  const sctx = splashCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(16, 16, 1, 16, 16, 14);
  sg.addColorStop(0.0, 'rgba(245, 251, 255, 0.85)');
  sg.addColorStop(0.45, 'rgba(228, 242, 252, 0.42)');
  sg.addColorStop(1.0, 'rgba(215, 235, 250, 0.0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 32, 32);

  const splashTex = new THREE.CanvasTexture(splashCanvas);
  splashTex.colorSpace = THREE.SRGBColorSpace;

  const splashGeo = new THREE.BufferGeometry();
  splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));

  const splashMat = new THREE.PointsMaterial({
    map: splashTex,
    size: 0.24,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  for (let i = 0; i < SPLASH_COUNT; i++) {
    splashPos[i * 3] = (rand() - 0.5) * 30;
    splashPos[i * 3 + 1] = -50;
    splashPos[i * 3 + 2] = (rand() - 0.5) * 30;
    splashLife[i] = rand() * 0.45;
    splashDur[i] = 0.25 + rand() * 0.3;
  }

  const splashes = new THREE.Points(splashGeo, splashMat);
  splashes.frustumCulled = false;
  splashes.visible = false;
  group.add(splashes);

  return {
    group,
    update: (
      boatX,
      boatY,
      boatZ,
      time,
      dt,
      rainIntensity,
      windDirX,
      windDirZ,
      windSpeedKnots,
      ampScale,
      speedScale,
      tintHex,
    ) => {
      if (rainIntensity < 0.02) {
        rainLines.visible = false;
        splashes.visible = false;
        return;
      }

      rainLines.visible = true;
      splashes.visible = rainIntensity > 0.16;

      lineMat.color.set(tintHex);
      lineMat.opacity = Math.min(0.56, rainIntensity * 0.54);
      splashMat.opacity = Math.min(0.52, (rainIntensity - 0.1) * 0.55);

      const windMs = windSpeedKnots * 0.5144;
      const fallSpeed = 21.0 + rainIntensity * 8.0;
      const streakLen = 0.85 + rainIntensity * 0.85;
      const slantX = windDirX * windMs * 0.11;
      const slantZ = windDirZ * windMs * 0.11;
      const halfXZ = BOX_XZ * 0.5;

      const posAttr = lineGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;

      for (let i = 0; i < activeStreaks; i++) {
        const sMul = speedMults[i];
        let ox = offsets[i * 3] + windDirX * windMs * 0.65 * sMul * dt;
        let oy = offsets[i * 3 + 1] - fallSpeed * sMul * dt;
        let oz = offsets[i * 3 + 2] + windDirZ * windMs * 0.65 * sMul * dt;

        if (oy < -2) oy += BOX_Y;
        if (ox > halfXZ) ox -= BOX_XZ;
        else if (ox < -halfXZ) ox += BOX_XZ;
        if (oz > halfXZ) oz -= BOX_XZ;
        else if (oz < -halfXZ) oz += BOX_XZ;

        offsets[i * 3] = ox;
        offsets[i * 3 + 1] = oy;
        offsets[i * 3 + 2] = oz;

        const wx = boatX + ox;
        const wy = boatY + oy;
        const wz = boatZ + oz;

        const base = i * 6;
        arr[base] = wx;
        arr[base + 1] = wy;
        arr[base + 2] = wz;
        arr[base + 3] = wx - slantX * streakLen;
        arr[base + 4] = wy + streakLen;
        arr[base + 5] = wz - slantZ * streakLen;
      }
      posAttr.needsUpdate = true;

      // Update wave-hugging rain splash ripples
      if (splashes.visible) {
        const spAttr = splashGeo.attributes.position as THREE.BufferAttribute;
        const sArr = spAttr.array as Float32Array;
        for (let i = 0; i < SPLASH_COUNT; i++) {
          splashLife[i] += dt;
          if (splashLife[i] >= splashDur[i]) {
            splashLife[i] = 0;
            const rx = boatX + (rand() - 0.5) * 28;
            const rz = boatZ + (rand() - 0.5) * 28;
            sArr[i * 3] = rx;
            sArr[i * 3 + 2] = rz;
            sArr[i * 3 + 1] = sampleWaveHeight(rx, rz, time, ampScale, speedScale) + 0.08;
          }
        }
        spAttr.needsUpdate = true;
      }
    },
    dispose: () => {
      lineGeo.dispose();
      lineMat.dispose();
      splashGeo.dispose();
      splashMat.dispose();
      splashTex.dispose();
    },
  };
}
