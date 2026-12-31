import * as THREE from 'three';
import type { BoatState, SeaPreset } from './types';
import { sampleWaveHeight } from './waves';

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  baseSize: number;
}

export interface SpraySystem {
  mesh: THREE.Points;
  update: (boat: BoatState, time: number, dt: number, preset: SeaPreset, foamColor: string, hullScale?: number) => void;
  burstHornWake: (boat: BoatState, time: number, hullScale?: number) => void;
  reset: () => void;
  dispose: () => void;
}

const MAX_PARTICLES = 220;

/**
 * Generates a soft feathered radial sea-mist / foam puff texture
 * so water spray reads like delicate organic droplets instead of hard polygons.
 */
function createSprayTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.32, 'rgba(246, 252, 255, 0.65)');
  g.addColorStop(0.68, 'rgba(232, 245, 252, 0.2)');
  g.addColorStop(1.0, 'rgba(220, 240, 250, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Zero-GC pooled Points particle system for soft organic bow spray mist
 * and stern prop-wash plumes.
 */
export function createSpraySystem(): SpraySystem {
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const alphas = new Float32Array(MAX_PARTICLES);
  const sizes = new Float32Array(MAX_PARTICLES);

  for (let i = 0; i < MAX_PARTICLES; i++) {
    positions[i * 3 + 1] = -200;
    alphas[i] = 0;
    sizes[i] = 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const tex = createSprayTexture();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMap: { value: tex },
      uColor: { value: new THREE.Color(0xf2f7fa) },
      uScale: { value: 420.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      attribute float aSize;
      uniform float uScale;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (uScale / max(1.0, -mvPosition.z)), 1.0, 96.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.01) discard;
        vec4 texel = texture2D(uMap, gl_PointCoord);
        float alpha = texel.a * vAlpha;
        if (alpha <= 0.01) discard;
        gl_FragColor = vec4(uColor * texel.rgb, alpha);
      }
    `,
  });

  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;

  const pool: SprayParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: -200,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1,
    baseSize: 1,
  }));

  let cursor = 0;
  let spawnAccum = 0;
  let seed = 31337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  function emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    baseSize: number,
  ) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.baseSize = baseSize;
  }

  return {
    mesh,
    update: (boat, time, dt, preset, foamColor, hullScale = 1.0) => {
      mat.uniforms.uColor.value.set(foamColor);

      const sinH = Math.sin(boat.heading);
      const cosH = Math.cos(boat.heading);
      const fwdX = -sinH;
      const fwdZ = -cosH;
      const rightX = cosH;
      const rightZ = -sinH;

      const absSpeed = Math.abs(boat.speed);
      const forwardSpeed = Math.max(0, boat.speed);

      const driftExtra = boat.drifting ? 42 + boat.driftCharge * 38 : 0;
      const boostExtra = boat.driftBoostTimer > 0 ? 22 : 0;
      const rate = (forwardSpeed * 6.4 + boat.waveImpact * 55 + driftExtra + boostExtra + (absSpeed > 0.8 ? 8 : 0)) * preset.sprayMultiplier;
      spawnAccum += rate * dt;

      let emitted = 0;
      while (spawnAccum >= 1 && emitted < 18) {
        spawnAccum -= 1;
        emitted++;

        if (boat.drifting && rand() < 0.58) {
          // Outward sweeping stern spray fan on the sliding flank during a hard drift!
          const slideSide = boat.driftDir !== 0 ? -boat.driftDir : 1;
          const along = (-1.2 - rand() * 2.1) * hullScale;
          const across = slideSide * (0.95 + rand() * 0.45) * Math.min(1.55, 0.78 + hullScale * 0.3);
          const wx = boat.x + fwdX * along + rightX * across;
          const wz = boat.z + fwdZ * along + rightZ * across;
          const wy = sampleWaveHeight(wx, wz, time, preset.amplitudeScale, preset.speedScale) + 0.16;
          const outSpd = 4.6 + forwardSpeed * 0.24 + boat.driftCharge * 3.8 + rand() * 2.2;
          emit(
            wx,
            wy,
            wz,
            rightX * slideSide * outSpd - fwdX * (1.2 + rand() * 1.4),
            1.6 + rand() * 2.2 + boat.driftCharge * 1.1,
            rightZ * slideSide * outSpd - fwdZ * (1.2 + rand() * 1.4),
            0.5 + rand() * 0.45,
            1.15 + rand() * 1.25 + boat.driftCharge * 0.65,
          );
        } else if (forwardSpeed > 1.8 && rand() < 0.65) {
          const side = rand() > 0.5 ? 1 : -1;
          const along = (1.6 + rand() * 1.45) * hullScale;
          const across = side * (0.6 + (1 - (along / hullScale - 1.6) / 1.45) * 0.45) * Math.min(1.45, 0.72 + hullScale * 0.28);
          const wx = boat.x + fwdX * along + rightX * across;
          const wz = boat.z + fwdZ * along + rightZ * across;
          const wy = sampleWaveHeight(wx, wz, time, preset.amplitudeScale, preset.speedScale) + 0.14;

          const outSpeed = (1.5 + forwardSpeed * 0.17) * (0.65 + rand() * 0.7);
          const upSpeed = (1.2 + forwardSpeed * 0.18 + boat.waveImpact * 2.1) * (0.6 + rand() * 0.7);
          emit(
            wx,
            wy,
            wz,
            rightX * side * outSpeed + fwdX * (forwardSpeed * 0.25) + (rand() - 0.5) * 0.7,
            upSpeed,
            rightZ * side * outSpeed + fwdZ * (forwardSpeed * 0.25) + (rand() - 0.5) * 0.7,
            0.55 + rand() * 0.5,
            0.85 + rand() * 0.95 + boat.waveImpact * 0.55,
          );
        } else {
          const wx = boat.x - fwdX * (3.15 + rand() * 0.85) * hullScale + rightX * (rand() - 0.5) * 1.1 * Math.min(1.6, hullScale);
          const wz = boat.z - fwdZ * (3.15 + rand() * 0.85) * hullScale + rightZ * (rand() - 0.5) * 1.1 * Math.min(1.6, hullScale);
          const wy = sampleWaveHeight(wx, wz, time, preset.amplitudeScale, preset.speedScale) + 0.1;
          emit(
            wx,
            wy,
            wz,
            -fwdX * (1.1 + absSpeed * 0.15) + (rand() - 0.5) * 1.2,
            0.55 + absSpeed * 0.05 + rand() * 0.5,
            -fwdZ * (1.1 + absSpeed * 0.15) + (rand() - 0.5) * 1.2,
            0.65 + rand() * 0.55,
            1.15 + rand() * 1.25,
          );
        }
      }

      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const alphaAttr = geo.attributes.aAlpha as THREE.BufferAttribute;
      const sizeAttr = geo.attributes.aSize as THREE.BufferAttribute;

      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = pool[i];
        if (!p.active) continue;

        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          positions[i * 3 + 1] = -200;
          alphas[i] = 0;
          continue;
        }

        p.vy -= 7.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= 1 - 1.3 * dt;
        p.vz *= 1 - 1.3 * dt;

        const lifeT = p.age / p.life;
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        alphas[i] = Math.sin(lifeT * Math.PI) * 0.68;
        sizes[i] = p.baseSize * (0.7 + lifeT * 1.35);
      }

      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
    },
    burstHornWake: (boat, time, hullScale = 1.0) => {
      const sinH = Math.sin(boat.heading);
      const cosH = Math.cos(boat.heading);
      const fwdX = -sinH;
      const fwdZ = -cosH;
      const rightX = cosH;
      const rightZ = -sinH;

      for (let i = 0; i < 18; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const wx = boat.x + fwdX * (1.2 + rand() * 1.8) * hullScale + rightX * side * 0.9 * Math.min(1.5, hullScale);
        const wz = boat.z + fwdZ * (1.2 + rand() * 1.8) * hullScale + rightZ * side * 0.9 * Math.min(1.5, hullScale);
        const wy = sampleWaveHeight(wx, wz, time, 1.0, 1.0) + 0.16;
        emit(
          wx,
          wy,
          wz,
          rightX * side * (1.4 + rand() * 1.5),
          2.0 + rand() * 1.4,
          rightZ * side * (1.4 + rand() * 1.5),
          0.65 + rand() * 0.4,
          1.25 + rand() * 0.85,
        );
      }
    },
    reset: () => {
      for (let i = 0; i < MAX_PARTICLES; i++) {
        pool[i].active = false;
        positions[i * 3 + 1] = -200;
        alphas[i] = 0;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}
