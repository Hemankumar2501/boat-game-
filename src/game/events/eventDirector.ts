/**
 * Pure TS Encounter Director for Shiverglass Reach.
 * Every 60-90 s of quiet sailing (weighted by weather/time), triggers one of
 * 5 region events without repeating the last three.
 */

export type ShiverglassEventId =
  | 'bottle_chart'
  | 'star_meteor'
  | 'skimmer_race'
  | 'rogue_wave'
  | 'drift_salvage';

export interface ActiveWorldEvent {
  id: ShiverglassEventId;
  label: string;
  hint: string;
  x: number;
  z: number;
  radius: number;
  timeRemaining: number;
  stage: number; // used by multi-ring skimmer race (0..2)
  completed: boolean;
}

export interface EventDirectorState {
  cooldownSec: number;
  recentIds: ShiverglassEventId[];
  activeEvent: ActiveWorldEvent | null;
  lastRewardBanner: string;
  lastRewardTimer: number;
}

export const EVENT_META: Record<
  ShiverglassEventId,
  { label: string; hint: string; radius: number; duration: number }
> = {
  bottle_chart: {
    label: 'Message in a Bottle',
    hint: 'Sail through the glowing corked bottle for Shells & a Story.',
    radius: 16,
    duration: 75,
  },
  star_meteor: {
    label: 'Fallen Star-Iron',
    hint: 'Recover the glowing star fragment from the sea.',
    radius: 16,
    duration: 65,
  },
  skimmer_race: {
    label: 'Skimmer Buoy Race',
    hint: 'Pass through 3 drifting rings for a speed surge & Shells.',
    radius: 18,
    duration: 55,
  },
  rogue_wave: {
    label: 'Rogue Crest',
    hint: 'Turn bow head-on or hold Ctrl to brace!',
    radius: 26,
    duration: 18,
  },
  drift_salvage: {
    label: 'Lost Merchant Crates',
    hint: 'Collect floating salvage crates for Shells & timber.',
    radius: 18,
    duration: 70,
  },
};

const ALL_EVENT_IDS: ShiverglassEventId[] = [
  'bottle_chart',
  'star_meteor',
  'skimmer_race',
  'rogue_wave',
  'drift_salvage',
];

export function createEventDirector(initialDelay = 62): EventDirectorState {
  return {
    cooldownSec: initialDelay,
    recentIds: [],
    activeEvent: null,
    lastRewardBanner: '',
    lastRewardTimer: 0,
  };
}

/**
 * Selects next event weighted by weather & time while NEVER repeating the last 3.
 */
export function pickNextEventId(
  director: EventDirectorState,
  weatherLabel: string,
  isNight: boolean,
  rng: () => number = Math.random,
): ShiverglassEventId {
  const blocked = new Set(director.recentIds.slice(-3));
  let candidates = ALL_EVENT_IDS.filter((id) => !blocked.has(id));
  if (candidates.length === 0) candidates = ALL_EVENT_IDS.slice();

  const weighted: Array<{ id: ShiverglassEventId; w: number }> = candidates.map((id) => {
    let w = 1.0;
    if (id === 'rogue_wave' && /storm|choppy|breezy/i.test(weatherLabel)) w = 2.6;
    if (id === 'star_meteor' && isNight) w = 2.5;
    if (id === 'bottle_chart' && /clear/i.test(weatherLabel)) w = 1.8;
    return { id, w };
  });

  const totalW = weighted.reduce((acc, item) => acc + item.w, 0);
  let roll = rng() * totalW;
  for (const item of weighted) {
    roll -= item.w;
    if (roll <= 0) return item.id;
  }
  return weighted[weighted.length - 1].id;
}

export function spawnWorldEvent(
  director: EventDirectorState,
  id: ShiverglassEventId,
  boatX: number,
  boatZ: number,
  boatHeading: number,
  rng: () => number = Math.random,
): ActiveWorldEvent {
  const meta = EVENT_META[id];
  const offsetAngle = boatHeading + (rng() - 0.5) * 0.65;
  const dist = id === 'rogue_wave' ? 68 : 95 + rng() * 65;
  const x = boatX - Math.sin(offsetAngle) * dist;
  const z = boatZ - Math.cos(offsetAngle) * dist;

  const ev: ActiveWorldEvent = {
    id,
    label: meta.label,
    hint: meta.hint,
    x,
    z,
    radius: meta.radius,
    timeRemaining: meta.duration,
    stage: 0,
    completed: false,
  };
  director.activeEvent = ev;
  director.recentIds.push(id);
  if (director.recentIds.length > 6) director.recentIds.shift();
  director.cooldownSec = 60 + rng() * 30;
  return ev;
}

export interface EventRewardOutcome {
  type: 'none' | 'completed' | 'expired' | 'rogue_braced' | 'rogue_hit' | 'race_checkpoint';
  shells: number;
  starIron: number;
  stories: number;
  renown: number;
  resolveGain: number;
  hullDamage: number;
  hullHeal: number;
  banner: string;
}

const NO_OUTCOME: EventRewardOutcome = {
  type: 'none',
  shells: 0,
  starIron: 0,
  stories: 0,
  renown: 0,
  resolveGain: 0,
  hullDamage: 0,
  hullHeal: 0,
  banner: '',
};

/**
 * Steps the encounter director during quiet sailing (`inCombat === false`).
 */
export function stepEventDirector(
  director: EventDirectorState,
  boatX: number,
  boatZ: number,
  boatHeading: number,
  boatBracing: boolean,
  dt: number,
  inCombat: boolean,
  weatherLabel: string,
  isNight: boolean,
  rng: () => number = Math.random,
): EventRewardOutcome {
  director.lastRewardTimer = Math.max(0, director.lastRewardTimer - dt);
  if (inCombat) return NO_OUTCOME;

  const active = director.activeEvent;
  if (!active) {
    director.cooldownSec -= dt;
    if (director.cooldownSec <= 0) {
      const id = pickNextEventId(director, weatherLabel, isNight, rng);
      const ev = spawnWorldEvent(director, id, boatX, boatZ, boatHeading, rng);
      director.lastRewardBanner = `${ev.label} Ahead!`;
      director.lastRewardTimer = 3.0;
    }
    return NO_OUTCOME;
  }

  active.timeRemaining -= dt;
  const dist = Math.hypot(active.x - boatX, active.z - boatZ);

  if (dist <= active.radius) {
    if (active.id === 'skimmer_race' && active.stage < 2) {
      active.stage += 1;
      const fwdAngle = boatHeading + (rng() - 0.5) * 0.4;
      active.x = boatX - Math.sin(fwdAngle) * 85;
      active.z = boatZ - Math.cos(fwdAngle) * 85;
      active.timeRemaining = Math.max(active.timeRemaining, 25);
      director.lastRewardBanner = `Ring ${active.stage}/3!`;
      director.lastRewardTimer = 1.6;
      return { ...NO_OUTCOME, type: 'race_checkpoint', resolveGain: 15, banner: `Ring ${active.stage}/3!` };
    }

    director.activeEvent = null;
    if (active.id === 'rogue_wave') {
      // Check if bow faces toward the wave origin
      const fwdX = -Math.sin(boatHeading);
      const fwdZ = -Math.cos(boatHeading);
      const toX = (active.x - boatX) / Math.max(0.1, dist);
      const toZ = (active.z - boatZ) / Math.max(0.1, dist);
      const headOn = fwdX * toX + fwdZ * toZ > 0.65;
      if (headOn || boatBracing) {
        const banner = 'Rogue Wave Cleaved! +20 Resolve';
        director.lastRewardBanner = banner;
        director.lastRewardTimer = 2.6;
        return { ...NO_OUTCOME, type: 'rogue_braced', renown: 10, resolveGain: 20, banner };
      }
      const banner = 'Broadside Wave! -15 HP';
      director.lastRewardBanner = banner;
      director.lastRewardTimer = 2.6;
      return { ...NO_OUTCOME, type: 'rogue_hit', hullDamage: 15, banner };
    }

    if (active.id === 'bottle_chart') {
      const banner = 'Bottle Read: +18 Shells · +1 Story';
      director.lastRewardBanner = banner;
      director.lastRewardTimer = 2.8;
      return { ...NO_OUTCOME, type: 'completed', shells: 18, stories: 1, renown: 8, banner };
    }
    if (active.id === 'star_meteor') {
      const banner = 'Fallen Star: +2 Star-Iron · +12 Shells';
      director.lastRewardBanner = banner;
      director.lastRewardTimer = 2.8;
      return { ...NO_OUTCOME, type: 'completed', shells: 12, starIron: 2, renown: 12, banner };
    }
    if (active.id === 'skimmer_race') {
      const banner = 'Race Won! +25 Shells · +10 Renown';
      director.lastRewardBanner = banner;
      director.lastRewardTimer = 2.8;
      return { ...NO_OUTCOME, type: 'completed', shells: 25, renown: 10, resolveGain: 25, banner };
    }
    const banner = 'Salvage Claimed! +30 Shells · +15 HP';
    director.lastRewardBanner = banner;
    director.lastRewardTimer = 2.8;
    return { ...NO_OUTCOME, type: 'completed', shells: 30, hullHeal: 15, renown: 6, banner };
  }

  if (active.timeRemaining <= 0) {
    director.activeEvent = null;
    return { ...NO_OUTCOME, type: 'expired' };
  }

  return NO_OUTCOME;
}
