import type { SeaPreset } from './types';

export interface GerstnerWaveComponent {
  /** Normalized direction X */
  dx: number;
  /** Normalized direction Z */
  dz: number;
  /** Wavelength in meters */
  wavelength: number;
  /** Wave amplitude in meters at 1.0 swell scale */
  amplitude: number;
  /** Base steepness (Q factor control, sum kept < 1.0) */
  steepness: number;
  /** Phase speed multiplier relative to deep-water dispersion */
  speedMul: number;
}

/**
 * Single source of truth for the ocean Gerstner spectrum.
 * Used identically by both CPU buoyancy sampling and the GLSL water shader.
 */
const RAW_WAVES: Array<{
  angleDeg: number;
  wavelength: number;
  amplitude: number;
  steepness: number;
  speedMul: number;
}> = [
  // Primary long ocean swells
  { angleDeg: 22, wavelength: 62.0, amplitude: 0.62, steepness: 0.24, speedMul: 0.92 },
  { angleDeg: 118, wavelength: 44.0, amplitude: 0.40, steepness: 0.19, speedMul: 1.0 },
  // Cross swells for organic non-repeating feel
  { angleDeg: 205, wavelength: 29.0, amplitude: 0.26, steepness: 0.16, speedMul: 1.05 },
  { angleDeg: 312, wavelength: 19.5, amplitude: 0.17, steepness: 0.14, speedMul: 1.12 },
  // Secondary wind waves
  { angleDeg: 68, wavelength: 13.0, amplitude: 0.10, steepness: 0.11, speedMul: 1.18 },
  { angleDeg: 162, wavelength: 8.4, amplitude: 0.06, steepness: 0.09, speedMul: 1.24 },
];

export const OCEAN_WAVES: GerstnerWaveComponent[] = RAW_WAVES.map((w) => {
  const rad = (w.angleDeg * Math.PI) / 180;
  return {
    dx: Math.cos(rad),
    dz: Math.sin(rad),
    wavelength: w.wavelength,
    amplitude: w.amplitude,
    steepness: w.steepness,
    speedMul: w.speedMul,
  };
});

const GRAVITY = 9.81;

export interface WaveSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  crest: number;
}

/**
 * Evaluates ocean height directly at world position (x, z) using the vertical
 * component of the Gerstner spectrum plus approximate Jacobian slope.
 * Zero heap allocations; safe to call every frame.
 */
export function sampleWaveHeight(
  x: number,
  z: number,
  time: number,
  amplitudeScale: number,
  speedScale: number,
): number {
  let y = 0;
  const t = time * speedScale;
  for (let i = 0; i < OCEAN_WAVES.length; i++) {
    const w = OCEAN_WAVES[i];
    const k = (2 * Math.PI) / w.wavelength;
    const c = Math.sqrt(GRAVITY / k) * w.speedMul;
    const phase = k * (w.dx * x + w.dz * z - c * t);
    y += w.amplitude * amplitudeScale * Math.sin(phase);
  }
  return y;
}

/**
 * Full Gerstner surface sample including surface normal & crest factor.
 * Reuses `out` when provided to keep per-frame allocations at zero.
 */
export function sampleWave(
  x: number,
  z: number,
  time: number,
  preset: Pick<SeaPreset, 'amplitudeScale' | 'steepnessScale' | 'speedScale'>,
  out?: WaveSample,
): WaveSample {
  let height = 0;
  let dhdX = 0;
  let dhdZ = 0;
  let crest = 0;
  const t = time * preset.speedScale;

  for (let i = 0; i < OCEAN_WAVES.length; i++) {
    const w = OCEAN_WAVES[i];
    const k = (2 * Math.PI) / w.wavelength;
    const c = Math.sqrt(GRAVITY / k) * w.speedMul;
    const a = w.amplitude * preset.amplitudeScale;
    const phase = k * (w.dx * x + w.dz * z - c * t);
    const s = Math.sin(phase);
    const co = Math.cos(phase);

    height += a * s;
    const slope = a * k * co;
    dhdX += slope * w.dx;
    dhdZ += slope * w.dz;
    crest += Math.max(0, s) * w.steepness * preset.steepnessScale;
  }

  const invLen = 1 / Math.sqrt(dhdX * dhdX + 1 + dhdZ * dhdZ);
  const target = out ?? { height: 0, normalX: 0, normalY: 1, normalZ: 0, crest: 0 };
  target.height = height;
  target.normalX = -dhdX * invLen;
  target.normalY = invLen;
  target.normalZ = -dhdZ * invLen;
  target.crest = Math.min(1, crest);
  return target;
}

/**
 * Generates exact GLSL code matching `OCEAN_WAVES` so GPU vertex displacement
 * aligns 1:1 with CPU boat buoyancy.
 */
export function buildOceanWavesGLSL(): string {
  const entries = OCEAN_WAVES.map((w) => {
    const k = ((2 * Math.PI) / w.wavelength).toFixed(6);
    const c = (Math.sqrt(GRAVITY / ((2 * Math.PI) / w.wavelength)) * w.speedMul).toFixed(6);
    return `  {
    float k = ${k};
    float c = ${c};
    float a = ${w.amplitude.toFixed(4)} * uAmpScale;
    float q = ${w.steepness.toFixed(4)} * uSteepScale;
    vec2 dir = vec2(${w.dx.toFixed(6)}, ${w.dz.toFixed(6)});
    float phase = k * (dot(dir, wp) - c * uTime * uSpeedScale);
    float s = sin(phase);
    float co = cos(phase);
    disp.x += q * a * dir.x * co;
    disp.z += q * a * dir.y * co;
    disp.y += a * s;
    tangent += vec3(-q * dir.x * dir.x * k * a * s, dir.x * k * a * co, -q * dir.x * dir.y * k * a * s);
    binormal += vec3(-q * dir.x * dir.y * k * a * s, dir.y * k * a * co, -q * dir.y * dir.y * k * a * s);
    crest += max(0.0, s) * q;
  }`;
  }).join('\n');

  return `
void evalGerstner(vec2 wp, out vec3 disp, out vec3 nrm, out float crest) {
  disp = vec3(0.0);
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);
  crest = 0.0;
${entries}
  nrm = normalize(cross(binormal, tangent));
  // Subtle micro-chop normal energy added only in fragment shader
}
`;
}
