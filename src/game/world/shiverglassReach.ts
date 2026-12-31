/**
 * Shiverglass Reach world data (pure TS, no Three.js imports).
 * 3 memorable islands + deterministic drifting ice floes + compass marker projection.
 */

export type IslandId = 'beaconhold' | 'keelhaven' | 'glass_sanctum';

export interface IslandDef {
  id: IslandId;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  dockRadius: number;
  hasPort: boolean;
  /** Visual archetype rendered by shiverglassScene.ts */
  kind: 'lighthouse' | 'hull_town' | 'frost_shrine';
  colorHex: string;
  oddityTitle: string;
  oddityBody: string;
}

/**
 * Landmarks framed on the horizon (starting boat spawns at [0, 0] facing North -Z).
 * Beaconhold sits prominently ahead-left so the player always has a landmark on the horizon!
 */
export const SHIVERGLASS_ISLANDS: IslandDef[] = [
  {
    id: 'beaconhold',
    name: 'Beaconhold',
    subtitle: 'The Eleven-Year Lighthouse',
    x: -115,
    z: -210,
    dockRadius: 46,
    hasPort: true,
    kind: 'lighthouse',
    colorHex: '#f4d498',
    oddityTitle: 'The Eleven-Year Lamp',
    oddityBody: 'Bran Tull kept this cold glass burning eleven winters for a ship that never came home.',
  },
  {
    id: 'keelhaven',
    name: 'Keelhaven',
    subtitle: 'Harbor of Upturned Hulls',
    x: 215,
    z: -390,
    dockRadius: 52,
    hasPort: true,
    kind: 'hull_town',
    colorHex: '#38bdf8',
    oddityTitle: 'Audience with the Goose Mayor',
    oddityBody: 'Every roof is a salvaged hull. Mayor Honk approves your sea tax in three loud syllables.',
  },
  {
    id: 'glass_sanctum',
    name: 'The Glass Sanctum',
    subtitle: 'Keep of the Frost Bell',
    x: -35,
    z: -620,
    dockRadius: 88, // entering triggers The Hoarfather reveal cutscene!
    hasPort: false,
    kind: 'frost_shrine',
    colorHex: '#7dd3fc',
    oddityTitle: 'The Drowned Belfry',
    oddityBody: 'Frozen arches ring gently whenever the wind swings north.',
  },
];

export interface IceFloe {
  id: number;
  x: number;
  z: number;
  radius: number;
  rotationY: number;
  height: number;
  driftVx: number;
  driftVz: number;
  shattered: boolean;
  respawnTimer: number;
}

export function createShiverglassFloes(): IceFloe[] {
  const floes: IceFloe[] = [];
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 20; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 75 + rand() * 520;
    const x = Math.cos(angle) * dist * 0.72 + (i % 2 === 0 ? -40 : 40);
    const z = -90 - rand() * 620;
    // Keep spawn point clear
    if (Math.hypot(x, z) < 62) continue;
    floes.push({
      id: i + 1,
      x,
      z,
      radius: 4.5 + rand() * 4.5,
      rotationY: rand() * Math.PI * 2,
      height: 1.0 + rand() * 1.1,
      driftVx: (rand() - 0.5) * 0.85,
      driftVz: (rand() - 0.5) * 0.65,
      shattered: false,
      respawnTimer: 0,
    });
  }
  return floes;
}

export interface CompassMarker {
  id: string;
  label: string;
  kind: 'island' | 'boss' | 'event' | 'bell';
  /** Degrees relative to ship bow (-180..+180; 0 = dead ahead, + = right) */
  relativeDeg: number;
  distanceMeters: number;
  color: string;
}

function wrapDeg(deg: number): number {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

export function computeCompassMarker(
  id: string,
  label: string,
  kind: CompassMarker['kind'],
  targetX: number,
  targetZ: number,
  boatX: number,
  boatZ: number,
  boatHeadingRad: number,
  color: string,
): CompassMarker {
  const dx = targetX - boatX;
  const dz = targetZ - boatZ;
  const distanceMeters = Math.round(Math.hypot(dx, dz));
  // Heading 0 = North (-Z), positive heading turns CCW (left)
  const worldBearingRad = Math.atan2(-dx, -dz);
  const relRad = boatHeadingRad - worldBearingRad;
  return {
    id,
    label,
    kind,
    relativeDeg: wrapDeg((relRad * 180) / Math.PI),
    distanceMeters,
    color,
  };
}
