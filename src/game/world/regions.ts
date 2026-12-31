/**
 * Phase 5: Seas 2 to 4 region definitions & distinct sailing twists (pure TS, no Three.js).
 * - Region 1: Shiverglass Reach (drifting floes, Frost Bell)
 * - Region 2: Lanternfall (permanent dusk, lamp visibility, Lamp Bell)
 * - Region 3: The Gallowgreen (giant kelp lanes grab slow ships, Root Bell)
 * - Region 4: Thunderstair (waterspout updraft pillars lift & surge, Storm Bell)
 */

import type { BellId } from '../save/saveSystem';
import type { SeaState, TimeOfDay, WeatherMode } from '../types';

export type RegionId =
  | 'shiverglass'
  | 'lanternfall'
  | 'gallowgreen'
  | 'thunderstair'
  | 'mirrormere'
  | 'cinder_shoals'
  | 'undertow';

export interface RegionLandmark {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  dockRadius: number;
  hasPort: boolean;
  bellShrine?: BellId;
  oddityTitle: string;
  oddityBody: string;
}

export interface RegionDef {
  id: RegionId;
  index: number;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  spawnX: number;
  spawnZ: number;
  radius: number;
  bellId: BellId;
  bellName: string;
  bossName: string;
  twistLabel: string;
  accentColor: string;
  defaultTime: TimeOfDay;
  defaultWeather: WeatherMode;
  defaultSea: SeaState;
  landmarks: RegionLandmark[];
}

export const REGIONS: RegionDef[] = [
  {
    id: 'shiverglass',
    index: 1,
    name: 'Shiverglass Reach',
    subtitle: 'Drifting Floes & Aurora',
    centerX: 0,
    centerZ: -380,
    spawnX: 0,
    spawnZ: 0,
    radius: 620,
    bellId: 'frost',
    bellName: 'Frost Bell',
    bossName: 'The Hoarfather',
    twistLabel: 'Ram floes at 16+ kt to shatter for Shells',
    accentColor: '#7dd3fc',
    defaultTime: 'morning',
    defaultWeather: 'auto',
    defaultSea: 'swell',
    landmarks: [],
  },
  {
    id: 'lanternfall',
    index: 2,
    name: 'Lanternfall',
    subtitle: 'Permanent Dusk & Floating Lamps',
    centerX: 0,
    centerZ: -1450,
    spawnX: 0,
    spawnZ: -1280,
    radius: 420,
    bellId: 'lamp',
    bellName: 'Lamp Bell',
    bossName: 'The Wickeater',
    twistLabel: 'Your Stern Lamp tier controls fog visibility',
    accentColor: '#fbbf24',
    defaultTime: 'sunset',
    defaultWeather: 'fog',
    defaultSea: 'calm',
    landmarks: [
      {
        id: 'stiltwick',
        name: 'Stiltwick Market',
        subtitle: 'Lantern Town on Stilts',
        x: -110,
        z: -1480,
        dockRadius: 48,
        hasPort: true,
        bellShrine: 'lamp',
        oddityTitle: 'The Wickeater Shrine',
        oddityBody: 'Hundreds of paper lamps float upward into dusk. Strike the bronze chime to awaken the Lamp Bell.',
      },
      {
        id: 'door_in_sea',
        name: 'The Upright Door',
        subtitle: 'A Door Standing in the Tide',
        x: 160,
        z: -1580,
        dockRadius: 44,
        hasPort: false,
        oddityTitle: 'One Keyless Frame',
        oddityBody: 'No wall holds it up. Waves slide calmly beneath the threshold.',
      },
    ],
  },
  {
    id: 'gallowgreen',
    index: 3,
    name: 'The Gallowgreen',
    subtitle: 'Kelp Towers Taller Than Masts',
    centerX: 0,
    centerZ: -2350,
    spawnX: 0,
    spawnZ: -2180,
    radius: 420,
    bellId: 'root',
    bellName: 'Root Bell',
    bossName: 'Old Mossback',
    twistLabel: 'Kelp grabs slow ships — keep speed up through lanes',
    accentColor: '#34d399',
    defaultTime: 'noon',
    defaultWeather: 'breezy',
    defaultSea: 'swell',
    landmarks: [
      {
        id: 'library_light',
        name: 'The Library Lighthouse',
        subtitle: 'Each Beam Shows a Final Hour',
        x: 115,
        z: -2380,
        dockRadius: 48,
        hasPort: true,
        bellShrine: 'root',
        oddityTitle: 'Archive of Tides',
        oddityBody: 'Moss climbs every shelf. Reading the keeper note unlocks the Root Bell.',
      },
      {
        id: 'mosskeep',
        name: 'Mosskeep Anchorage',
        subtitle: 'Timber Pylons Over Kelp',
        x: -145,
        z: -2490,
        dockRadius: 46,
        hasPort: true,
        oddityTitle: 'The Moving Lanes',
        oddityBody: 'Green stalks shift with the swell. Fast hulls slice clean through.',
      },
    ],
  },
  {
    id: 'thunderstair',
    index: 4,
    name: 'Thunderstair',
    subtitle: 'Waterspouts Like Pillars',
    centerX: 0,
    centerZ: -3250,
    spawnX: 0,
    spawnZ: -3080,
    radius: 440,
    bellId: 'storm',
    bellName: 'Storm Bell',
    bossName: 'Skein',
    twistLabel: 'Ride waterspouts for vertical lift & wind surge',
    accentColor: '#c084fc',
    defaultTime: 'night',
    defaultWeather: 'storm',
    defaultSea: 'choppy',
    landmarks: [
      {
        id: 'spoutstep',
        name: 'Spoutstep Terrace',
        subtitle: 'Cliff Harbor Above the Gale',
        x: -105,
        z: -3280,
        dockRadius: 50,
        hasPort: true,
        bellShrine: 'storm',
        oddityTitle: 'Copper Lightning Spire',
        oddityBody: 'A singing spire catches every bolt. Touch the bell plate to claim the Storm Bell.',
      },
      {
        id: 'tomorrow_festival',
        name: 'Festival of Tomorrow',
        subtitle: 'Ending Tomorrow for Forty Years',
        x: 175,
        z: -3380,
        dockRadius: 46,
        hasPort: true,
        oddityTitle: 'Unfinished Banner',
        oddityBody: 'Lantern cords still read "Last Night!" while musicians play through the rain.',
      },
    ],
  },
  {
    id: 'mirrormere',
    index: 5,
    name: 'Mirrormere',
    subtitle: 'Dead Calm & Stars at Noon',
    centerX: 0,
    centerZ: -4150,
    spawnX: 0,
    spawnZ: -3980,
    radius: 420,
    bellId: 'glass',
    bellName: 'Glass Bell',
    bossName: 'The Other Wren',
    twistLabel: 'No wind — oar momentum & glassy reflection',
    accentColor: '#e2e8f0',
    defaultTime: 'night',
    defaultWeather: 'clear',
    defaultSea: 'calm',
    landmarks: [
      {
        id: 'shard_quay',
        name: 'Shard Quay',
        subtitle: 'Mirror-Stone Pier',
        x: 110,
        z: -4180,
        dockRadius: 48,
        hasPort: true,
        bellShrine: 'glass',
        oddityTitle: 'Pool of Reflections',
        oddityBody: 'Each sailor meets a reflection that speaks their fear. Strike the clear chime for the Glass Bell.',
      },
    ],
  },
  {
    id: 'cinder_shoals',
    index: 6,
    name: 'Cinder Shoals',
    subtitle: 'Black Sand & Lava Falls',
    centerX: 0,
    centerZ: -5050,
    spawnX: 0,
    spawnZ: -4880,
    radius: 420,
    bellId: 'forge',
    bellName: 'Forge Bell',
    bossName: 'The Muffler',
    twistLabel: 'Thermal vents scorch hulls — brace or steer clear',
    accentColor: '#fb923c',
    defaultTime: 'sunset',
    defaultWeather: 'breezy',
    defaultSea: 'choppy',
    landmarks: [
      {
        id: 'volcano_kitchen',
        name: 'Caldera Kitchen',
        subtitle: 'Public Volcano Stove (Pym Banned)',
        x: -115,
        z: -5080,
        dockRadius: 48,
        hasPort: true,
        bellShrine: 'forge',
        oddityTitle: 'The Iron Hearth Bell',
        oddityBody: 'Steam rises from a cast bell cooled in magma. Claim the Forge Bell before Ash closes the strait.',
      },
    ],
  },
  {
    id: 'undertow',
    index: 7,
    name: 'The Undertow',
    subtitle: 'A Whirlpool the Size of a City',
    centerX: 0,
    centerZ: -5950,
    spawnX: 0,
    spawnZ: -5760,
    radius: 480,
    bellId: 'tide',
    bellName: 'Tide Bell',
    bossName: 'The Undertow',
    twistLabel: 'Spiral inward current pulls around the Eye',
    accentColor: '#38bdf8',
    defaultTime: 'night',
    defaultWeather: 'storm',
    defaultSea: 'choppy',
    landmarks: [
      {
        id: 'first_shore_gate',
        name: 'Eye of the Tide',
        subtitle: 'Threshold of the First Shore',
        x: 0,
        z: -5980,
        dockRadius: 64,
        hasPort: true,
        bellShrine: 'tide',
        oddityTitle: 'Ring All Seven Together',
        oddityBody: 'No single hand can quiet the Undertow. Call the crew to sing it back to sleep.',
      },
    ],
  },
];

export function getRegionById(id: RegionId): RegionDef {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0];
}

export function getActiveRegion(x: number, z: number): RegionDef {
  if (z <= -5500) return REGIONS[6];
  if (z <= -4600) return REGIONS[5];
  if (z <= -3700) return REGIONS[4];
  if (z <= -2800) return REGIONS[3];
  if (z <= -1900) return REGIONS[2];
  if (z <= -1000) return REGIONS[1];
  return REGIONS[0];
}

export interface KelpZone {
  x: number;
  z: number;
  radius: number;
}

export interface Waterspout {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface FloatingLamp {
  x: number;
  z: number;
  phase: number;
}

export function createLanternfallLamps(): FloatingLamp[] {
  const out: FloatingLamp[] = [];
  let seed = 4401;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 48; i++) {
    out.push({
      x: (rand() - 0.5) * 460,
      z: -1240 - rand() * 440,
      phase: rand() * Math.PI * 2,
    });
  }
  return out;
}

export function createGallowgreenKelp(): KelpZone[] {
  const out: KelpZone[] = [];
  let seed = 7713;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 24; i++) {
    out.push({
      x: (rand() - 0.5) * 420,
      z: -2150 - rand() * 440,
      radius: 14 + rand() * 14,
    });
  }
  return out;
}

export function createThunderstairSpouts(): Waterspout[] {
  const out: Waterspout[] = [];
  let seed = 2029;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 8; i++) {
    out.push({
      x: (rand() - 0.5) * 380,
      z: -3080 - rand() * 420,
      radius: 18 + rand() * 8,
      height: 85 + rand() * 45,
    });
  }
  return out;
}

export interface TwistResult {
  /** Override fog density (Lanternfall lamp visibility) */
  fogDensityOverride: number | null;
  /** Speed multiplier (Gallowgreen kelp grabs slow ships!) */
  kelpGrabbed: boolean;
  speedDragMul: number;
  /** Vertical lift impulse + forward boost (Thunderstair waterspouts!) */
  spoutRiding: boolean;
  liftDeltaY: number;
  surgeBoost: number;
  /** Cinder Shoals thermal heat damage per tick (reduced by Brace) */
  heatDamage: number;
  /** Undertow inward spiral current delta */
  swirlVx: number;
  swirlVz: number;
}

export function evaluateRegionSailingTwist(
  regionId: RegionId,
  boatX: number,
  boatZ: number,
  boatSpeed: number,
  lampLevel: number,
  kelpZones: readonly KelpZone[],
  spouts: readonly Waterspout[],
  dt: number,
  boatBracing = false,
): TwistResult {
  const res: TwistResult = {
    fogDensityOverride: null,
    kelpGrabbed: false,
    speedDragMul: 1.0,
    spoutRiding: false,
    liftDeltaY: 0,
    surgeBoost: 0,
    heatDamage: 0,
    swirlVx: 0,
    swirlVz: 0,
  };

  if (regionId === 'lanternfall') {
    // Upgraded Stern Lamp visibly pushes back Lanternfall's dusk haze!
    res.fogDensityOverride = Math.max(0.0038, 0.0112 - lampLevel * 0.0022);
    return res;
  }

  if (regionId === 'gallowgreen') {
    for (let i = 0; i < kelpZones.length; i++) {
      const k = kelpZones[i];
      if (Math.hypot(boatX - k.x, boatZ - k.z) <= k.radius) {
        if (Math.abs(boatSpeed) < 6.4) {
          res.kelpGrabbed = true;
          res.speedDragMul = Math.max(0.4, 1 - dt * 2.1);
        }
        break;
      }
    }
    return res;
  }

  if (regionId === 'thunderstair') {
    for (let i = 0; i < spouts.length; i++) {
      const s = spouts[i];
      if (Math.hypot(boatX - s.x, boatZ - s.z) <= s.radius) {
        res.spoutRiding = true;
        res.liftDeltaY = 12.5 * dt;
        res.surgeBoost = 9.0 * dt;
        break;
      }
    }
    return res;
  }

  if (regionId === 'cinder_shoals') {
    // Thermal vents near the center shoals scorch unprotected hulls
    const distVent = Math.hypot(boatX + 20, boatZ + 5050);
    if (distVent <= 95) {
      res.heatDamage = (boatBracing ? 1.6 : 4.2) * dt;
    }
    return res;
  }

  if (regionId === 'undertow') {
    // City-sized spiral whirlpool pulls inward & tangentially around (0, -5980)
    const cx = 0;
    const cz = -5980;
    const dx = cx - boatX;
    const dz = cz - boatZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 32 && dist < 340) {
      const nx = dx / dist;
      const nz = dz / dist;
      // Tangential swirl + gentle inward drift
      res.swirlVx = (nx * 2.2 - nz * 4.5) * dt;
      res.swirlVz = (nz * 2.2 + nx * 4.5) * dt;
    }
    return res;
  }

  return res;
}
