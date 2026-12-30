import * as THREE from 'three';
import type { TimeOfDay } from './types';

export interface AtmospherePreset {
  id: TimeOfDay;
  label: string;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  skyTopColor: string;
  skyMidColor: string;
  skyHorizonColor: string;
  sunDiscColor: string;
  sunGlowColor: string;
  sunLightColor: string;
  sunLightIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  rimLightColor: string;
  rimLightIntensity: number;
  waterDeepColor: string;
  waterShallowColor: string;
  waterScatterColor: string;
  waterFoamColor: string;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  starOpacity: number;
  boatLightIntensity: number;
}

export const ATMOSPHERE_PRESETS: Record<TimeOfDay, AtmospherePreset> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    sunElevationDeg: 20,
    sunAzimuthDeg: 224,
    skyTopColor: '#174f8a',
    skyMidColor: '#4f92c8',
    skyHorizonColor: '#c9ddec',
    sunDiscColor: '#fff6e2',
    sunGlowColor: '#ffd29d',
    sunLightColor: '#ffe4be',
    sunLightIntensity: 2.45,
    hemiSkyColor: '#86bee8',
    hemiGroundColor: '#0e3c57',
    hemiIntensity: 1.0,
    rimLightColor: '#ffd4a3',
    rimLightIntensity: 0.55,
    waterDeepColor: '#021c33',
    waterShallowColor: '#084c6b',
    waterScatterColor: '#107f8f',
    waterFoamColor: '#f2f7fa',
    fogColor: '#c9ddec',
    fogDensity: 0.00118,
    exposure: 1.02,
    starOpacity: 0.0,
    boatLightIntensity: 0.2,
  },
  noon: {
    id: 'noon',
    label: 'Noon',
    sunElevationDeg: 48,
    sunAzimuthDeg: 202,
    skyTopColor: '#0d4a8e',
    skyMidColor: '#3984c7',
    skyHorizonColor: '#a6d2eb',
    sunDiscColor: '#ffffff',
    sunGlowColor: '#dceeff',
    sunLightColor: '#fff8ec',
    sunLightIntensity: 2.75,
    hemiSkyColor: '#91c9f0',
    hemiGroundColor: '#083a59',
    hemiIntensity: 1.08,
    rimLightColor: '#c2e4ff',
    rimLightIntensity: 0.45,
    waterDeepColor: '#011932',
    waterShallowColor: '#074d75',
    waterScatterColor: '#0f8c9e',
    waterFoamColor: '#f5fafe',
    fogColor: '#a6d2eb',
    fogDensity: 0.0011,
    exposure: 1.0,
    starOpacity: 0.0,
    boatLightIntensity: 0.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    sunElevationDeg: 7.5,
    sunAzimuthDeg: 204,
    skyTopColor: '#162044',
    skyMidColor: '#6b3e62',
    skyHorizonColor: '#e88a55',
    sunDiscColor: '#fff0c9',
    sunGlowColor: '#ff7a33',
    sunLightColor: '#ff9d56',
    sunLightIntensity: 2.35,
    hemiSkyColor: '#7f5e8a',
    hemiGroundColor: '#132133',
    hemiIntensity: 0.8,
    rimLightColor: '#ffaa66',
    rimLightIntensity: 0.85,
    waterDeepColor: '#050f21',
    waterShallowColor: '#0f2f4d',
    waterScatterColor: '#1c5d6b',
    waterFoamColor: '#f5dfd2',
    fogColor: '#e88a55',
    fogDensity: 0.00125,
    exposure: 1.06,
    starOpacity: 0.12,
    boatLightIntensity: 1.25,
  },
  night: {
    id: 'night',
    label: 'Night',
    sunElevationDeg: 24,
    sunAzimuthDeg: 212,
    skyTopColor: '#020712',
    skyMidColor: '#061528',
    skyHorizonColor: '#132d48',
    sunDiscColor: '#ddeaff',
    sunGlowColor: '#4876ab',
    sunLightColor: '#8ab4e6',
    sunLightIntensity: 1.15,
    hemiSkyColor: '#23456b',
    hemiGroundColor: '#040e1a',
    hemiIntensity: 0.72,
    rimLightColor: '#6da2d8',
    rimLightIntensity: 0.65,
    waterDeepColor: '#010914',
    waterShallowColor: '#061e34',
    waterScatterColor: '#0b425b',
    waterFoamColor: '#9ec0d6',
    fogColor: '#132d48',
    fogDensity: 0.00145,
    exposure: 1.16,
    starOpacity: 1.0,
    boatLightIntensity: 2.6,
  },
};

export function computeSunDirection(elevationDeg: number, azimuthDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const theta = THREE.MathUtils.degToRad(azimuthDeg);
  return out.setFromSphericalCoords(1, phi, theta).normalize();
}

export interface SkySystem {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  starsMaterial: THREE.PointsMaterial;
  dispose: () => void;
}

/**
 * Procedural atmospheric sky dome with Rayleigh-like vertical gradient,
 * glowing sun/moon disc, soft wispy horizon clouds, and night starfield.
 * Matches tonemapping & colorspace with ocean shader so horizon is 100% seamless.
 */
export function createSkySystem(initial: AtmospherePreset): SkySystem {
  const group = new THREE.Group();
  const sunDir = computeSunDirection(initial.sunElevationDeg, initial.sunAzimuthDeg);

  const skyGeo = new THREE.SphereGeometry(2600, 48, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(initial.skyTopColor) },
      uMidColor: { value: new THREE.Color(initial.skyMidColor) },
      uHorizonColor: { value: new THREE.Color(initial.skyHorizonColor) },
      uSunDiscColor: { value: new THREE.Color(initial.sunDiscColor) },
      uSunGlowColor: { value: new THREE.Color(initial.sunGlowColor) },
      uSunDir: { value: sunDir.clone() },
      uTime: { value: 0 },
      uCloudOpacity: { value: 0.36 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDiscColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloudOpacity;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);

        // Smooth 3-stop sky dome gradient
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, elev));
        sky = mix(sky, uTopColor, smoothstep(0.18, 0.82, elev));

        // Soft warm atmospheric haze near the horizon beneath sun azimuth
        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float safeSunCos = max(sunCos, 0.0001);
        float horizonGlow = pow(safeSunCos, 6.0) * smoothstep(0.0, 0.08, elev) * exp(-elev * 5.0) * 0.42;
        sky += uSunGlowColor * horizonGlow;

        // Broad Mie scatter halo + crisp solar/lunar disc
        float mie = pow(safeSunCos, 36.0) * 0.35 + pow(safeSunCos, 160.0) * 0.55;
        float disc = smoothstep(0.9986, 0.99945, sunCos) * 1.9;
        sky += (uSunGlowColor * mie + uSunDiscColor * disc) * smoothstep(-0.02, 0.04, elev);

        // High wispy maritime cirrus clouds
        if (dir.y > 0.02) {
          vec2 cloudUv = dir.xz / (dir.y + 0.19) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
          float c1 = fbm(cloudUv * 1.4);
          float c2 = fbm(cloudUv * 3.1 - vec2(uTime * 0.005, 0.0));
          float cloudMask = smoothstep(0.47, 0.82, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.03, 0.2, dir.y) * smoothstep(0.98, 0.35, dir.y);
          vec3 cloudCol = mix(uHorizonColor * 1.08, uSunDiscColor, 0.25 + pow(safeSunCos, 4.0) * 0.5);
          sky = mix(sky, cloudCol, cloudMask * horizonFade * uCloudOpacity);
        }

        // Exact horizon blend into fog color below y=0 for zero seam
        sky = mix(uHorizonColor, sky, smoothstep(0.0, 0.015, max(dir.y, 0.0)));

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, material);
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  // Subtle starfield for sunset & night skies
  const starCount = 1200;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < starCount; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.08 + v * 0.92); // upper hemisphere only
    const r = 1950;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = 0.8 + rand() * 0.2;
    starColors[i * 3] = tint * (0.9 + rand() * 0.1);
    starColors[i * 3 + 1] = tint * (0.92 + rand() * 0.08);
    starColors[i * 3 + 2] = tint;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

  const starsMaterial = new THREE.PointsMaterial({
    size: 3.4,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: initial.starOpacity,
    depthWrite: false,
    fog: false,
  });

  const stars = new THREE.Points(starGeo, starsMaterial);
  stars.frustumCulled = false;
  group.add(stars);

  return {
    group,
    material,
    starsMaterial,
    dispose: () => {
      skyGeo.dispose();
      material.dispose();
      starGeo.dispose();
      starsMaterial.dispose();
    },
  };
}
