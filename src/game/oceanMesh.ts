import * as THREE from 'three';
import { buildOceanWavesGLSL } from './waves';
import type { AtmospherePreset } from './atmosphere';
import type { SeaPreset } from './types';

export interface OceanSystem {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  updateCenter: (boatX: number, boatZ: number, heading: number, speed: number) => void;
  dispose: () => void;
}

/**
 * Creates a non-linearly warped square grid centered at (0, 0) where vertex
 * density is super tight around the boat (~0.55m spacing) and stretches
 * smoothly to 1800m at the horizon, yielding a truly endless ocean without
 * visible tiling edges or high vertex cost.
 */
function buildAdaptiveOceanGeometry(segments: number, maxExtent: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(2, 2, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i); // -1..1
    const nz = pos.getZ(i); // -1..1

    // Radial power curve keeps near-boat geometry dense while stretching to horizon
    const rx = Math.sign(nx) * (Math.abs(nx) * 0.14 + Math.pow(Math.abs(nx), 3.15) * 0.86);
    const rz = Math.sign(nz) * (Math.abs(nz) * 0.14 + Math.pow(Math.abs(nz), 3.15) * 0.86);

    pos.setXYZ(i, rx * maxExtent, 0, rz * maxExtent);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

export function createOceanSystem(
  atmosphere: AtmospherePreset,
  sea: SeaPreset,
  sunDir: THREE.Vector3,
  isSoftwareGl: boolean,
): OceanSystem {
  const segments = isSoftwareGl ? 132 : 210;
  const maxExtent = 2400;
  const geometry = buildAdaptiveOceanGeometry(segments, maxExtent);

  const gerstnerGLSL = buildOceanWavesGLSL();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOffsetXZ: { value: new THREE.Vector2(0, 0) },
      uBoatPosXZ: { value: new THREE.Vector2(0, 0) },
      uBoatForwardXZ: { value: new THREE.Vector2(0, -1) },
      uBoatSpeed: { value: 0 },
      uHullScale: { value: 1.0 },

      uAmpScale: { value: sea.amplitudeScale },
      uSteepScale: { value: sea.steepnessScale },
      uSpeedScale: { value: sea.speedScale },
      uFoamBias: { value: sea.foamBias },

      uSunDir: { value: sunDir.clone() },
      uSunDiscColor: { value: new THREE.Color(atmosphere.sunDiscColor) },
      uSunGlowColor: { value: new THREE.Color(atmosphere.sunGlowColor) },
      uSkyHorizonColor: { value: new THREE.Color(atmosphere.skyHorizonColor) },
      uSkyTopColor: { value: new THREE.Color(atmosphere.skyTopColor) },

      uDeepColor: { value: new THREE.Color(atmosphere.waterDeepColor) },
      uShallowColor: { value: new THREE.Color(atmosphere.waterShallowColor) },
      uScatterColor: { value: new THREE.Color(atmosphere.waterScatterColor) },
      uFoamColor: { value: new THREE.Color(atmosphere.waterFoamColor) },
      uFoamLightScale: { value: 1.0 },
      uFogColor: { value: new THREE.Color(atmosphere.fogColor) },
      uFogDensity: { value: atmosphere.fogDensity },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uOffsetXZ;
      uniform float uAmpScale;
      uniform float uSteepScale;
      uniform float uSpeedScale;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vCrest;
      varying float vDist;

      ${gerstnerGLSL}

      void main() {
        vec2 worldXZ = position.xz + uOffsetXZ;
        vec3 disp;
        vec3 nrm;
        float crest;
        evalGerstner(worldXZ, disp, nrm, crest);

        // Dampen extreme horizontal displacement far away to eliminate edge shimmer
        float d = length(position.xz);
        float nearFade = 1.0 - smoothstep(260.0, 1200.0, d);

        vec3 displacedWorld = vec3(
          worldXZ.x + disp.x * nearFade,
          disp.y * mix(0.0, 1.0, nearFade),
          worldXZ.y + disp.z * nearFade
        );

        vWorldPos = displacedWorld;
        vWaveNormal = normalize(mix(vec3(0.0, 1.0, 0.0), nrm, nearFade));
        vCrest = crest * nearFade;
        vDist = length(cameraPosition - displacedWorld);

        gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uBoatPosXZ;
      uniform vec2 uBoatForwardXZ;
      uniform float uBoatSpeed;
      uniform float uHullScale;
      uniform float uFoamBias;

      uniform vec3 uSunDir;
      uniform vec3 uSunDiscColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSkyHorizonColor;
      uniform vec3 uSkyTopColor;

      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uScatterColor;
      uniform vec3 uFoamColor;
      uniform float uFoamLightScale;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vCrest;
      varying float vDist;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float microHeight(vec2 p, float t) {
        float n = 0.0;
        n += vnoise(p * 0.55 + vec2(t * 0.62, -t * 0.38)) * 0.48;
        n += vnoise(p * 1.45 - vec2(t * 0.74, t * 0.44)) * 0.32;
        n += vnoise(p * 3.6 + vec2(-t * 0.88, t * 0.71)) * 0.20;
        return n;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float distFade = 1.0 - smoothstep(55.0, 620.0, vDist);

        // Multi-scale procedural capillary ripples for crisp sparkling water texture
        float eps = 0.24;
        float hC = microHeight(wp, uTime);
        float hX = microHeight(wp + vec2(eps, 0.0), uTime);
        float hZ = microHeight(wp + vec2(0.0, eps), uTime);
        vec3 microN = normalize(vec3((hC - hX) * 1.95 * distFade, 1.0, (hC - hZ) * 1.95 * distFade));

        vec3 N = normalize(vec3(
          vWaveNormal.x + microN.x * 0.52,
          vWaveNormal.y,
          vWaveNormal.z + microN.z * 0.52
        ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Balanced Fresnel so rich deep ocean blues shine through troughs while crests reflect sky
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = 0.02 + 0.84 * pow(max(1.0 - ndotv, 0.0001), 4.2);

        // Deep sapphire trough to sunlit turquoise wave face
        float elevFactor = clamp(vWorldPos.y * 0.46 + 0.38, 0.0, 1.0);
        vec3 baseWater = mix(uDeepColor, uShallowColor, elevFactor * 0.68);
        // Darken wave backs slightly for dramatic rolling volume
        float waveLight = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        baseWater *= mix(0.68, 1.18, waveLight);

        // Subsurface scattering emerald-turquoise glow on thin backlit crests
        vec3 H_sss = normalize(L + N * 0.5);
        float sss = pow(max(clamp(dot(V, -H_sss), 0.0, 1.0), 0.0001), 3.0) * (0.35 + 0.9 * clamp(vCrest, 0.0, 1.0));
        sss += smoothstep(0.16, 0.85, vCrest) * 0.34 * max(L.y + 0.3, 0.2);
        vec3 waterCol = baseWater + uScatterColor * sss * 0.85;

        // Sky dome reflection tint
        vec3 R = reflect(-V, N);
        float reflElev = clamp(R.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizonColor, uSkyTopColor, pow(max(reflElev, 0.0001), 0.62));
        float sunReflCos = max(dot(R, L), 0.0);
        skyRefl += uSunGlowColor * pow(max(sunReflCos, 0.0001), 20.0) * 0.32;

        vec3 color = mix(waterCol, skyRefl, clamp(fresnel * 0.72, 0.04, 0.72));

        // Dual-lobe solar/lunar specular glitter path
        vec3 H = normalize(L + V);
        float ndoth = max(dot(N, H), 0.0);
        float safeNdoth = max(ndoth, 0.0001);
        float specBroad = pow(safeNdoth, 56.0) * 0.32;
        float specSharp = pow(safeNdoth, 460.0) * 2.15;
        float sparkle = pow(safeNdoth, 120.0) * smoothstep(0.58, 0.9, hC) * 1.25 * distFade;
        color += (uSunGlowColor * specBroad + uSunDiscColor * (specSharp + sparkle)) * smoothstep(-0.08, 0.12, L.y);

        // Multi-scale lacy breakup keeps storm crests textured instead of flat white slabs
        float foamCoarse = vnoise(wp * 0.34 + vec2(uTime * 0.22, -uTime * 0.16));
        float foamMid = vnoise(wp * 1.15 - vec2(uTime * 0.3, uTime * 0.24));
        float foamFine = vnoise(wp * 3.25 + vec2(-uTime * 0.48, uTime * 0.36));
        float foamNoise = foamCoarse * foamMid;
        float lacyWeb = smoothstep(0.28, 0.78, foamMid * 0.62 + foamFine * 0.38);
        float crestRaw = smoothstep(uFoamBias, uFoamBias + 0.30, vCrest + foamNoise * 0.38);
        float crestFoam = crestRaw * (0.24 + 0.76 * lacyWeb) * (0.18 + 0.82 * distFade);
        // Subtle foam lace cap along peak ridges only
        crestFoam = max(crestFoam, smoothstep(uFoamBias + 0.18, uFoamBias + 0.44, vCrest + foamFine * 0.14) * 0.72 * distFade);

        // Hull waterline contact foam collar + Kelvin V-wake ribbon etched into water surface
        vec2 rel = wp - uBoatPosXZ;
        vec2 fwd = normalize(uBoatForwardXZ);
        vec2 right = vec2(-fwd.y, fwd.x);
        float along = dot(rel, fwd);
        float across = dot(rel, right);

        float hullDist = length(vec2(along / (3.45 * uHullScale), across / (1.48 * mix(1.0, 1.35, clamp(uHullScale - 1.0, 0.0, 1.0)))));
        float contactRing = (1.0 - smoothstep(0.76, 1.38, hullDist)) * smoothstep(0.5, 0.85, hullDist);
        float speedFactor = clamp(abs(uBoatSpeed) / 10.0, 0.0, 1.4);
        float collarFoam = contactRing * (0.22 + 0.62 * speedFactor) * (0.52 + 0.48 * foamNoise * 2.2);

        float wakeFoam = 0.0;
        float wakeStart = 0.6 * uHullScale;
        if (along < -wakeStart && along > -68.0 * max(1.0, uHullScale * 0.85)) {
          float distBehind = -along - wakeStart;
          float armOffset = 1.0 + distBehind * 0.28;
          float armWidth = 0.48 + distBehind * 0.062;
          float armMask = exp(-pow((abs(across) - armOffset) / armWidth, 2.0));
          float centerChurn = exp(-pow(across / (0.62 + distBehind * 0.052), 2.0)) * exp(-distBehind * 0.075);
          float wakeFade = exp(-distBehind * 0.042) * smoothstep(0.25, 1.6, distBehind);
          float churnNoise = 0.45 + 0.55 * vnoise(wp * 0.9 - fwd * uTime * 2.4);
          wakeFoam = (armMask * 0.82 + centerChurn * 1.0) * wakeFade * churnNoise * speedFactor;
        }

        float bowWave = 0.0;
        if (along > 1.0 && along < 5.5) {
          float bowDist = length(vec2((along - 3.0) * 1.15, across * 1.0));
          bowWave = exp(-bowDist * bowDist * 0.65) * clamp(uBoatSpeed / 9.0, 0.0, 1.2) * 0.8;
        }

        float totalFoam = clamp(crestFoam * 0.8 + collarFoam * 0.88 + wakeFoam * 0.88 + bowWave * 0.68, 0.0, 0.86);
        // Scale foam luminance by ambient sky/storm/night light so foam never glows like flat white patches
        vec3 litFoamColor = uFoamColor * clamp(uFoamLightScale, 0.24, 1.05);
        color = mix(color, litFoamColor, totalFoam);

        // Soft underwater shadow beneath the hull footprint
        float hullOcc = (1.0 - smoothstep(0.45, 0.95, hullDist)) * 0.34;
        color *= (1.0 - hullOcc);

        // Guaranteed seamless 100% horizon fog fade well inside mesh boundary (no edge seam!)
        float fogDist = vDist * uFogDensity;
        float fogExp = 1.0 - exp(-(fogDist * fogDist));
        float edgeFade = smoothstep(850.0, 1950.0, vDist);
        float fogFactor = max(fogExp, edgeFade);
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    updateCenter: (boatX: number, boatZ: number, heading: number, speed: number) => {
      // Snap mesh offset loosely? No, evaluating Gerstner in true worldXZ means
      // moving uOffsetXZ continuously keeps waves locked stationary in world space!
      material.uniforms.uOffsetXZ.value.set(boatX, boatZ);
      material.uniforms.uBoatPosXZ.value.set(boatX, boatZ);
      material.uniforms.uBoatForwardXZ.value.set(-Math.sin(heading), -Math.cos(heading));
      material.uniforms.uBoatSpeed.value = speed;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
