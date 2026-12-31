/**
 * Versioned autosave & progression system (pure TS, no Three.js imports).
 * Supports 3 save slots in localStorage (try/catch safe), version migration,
 * and portable text-code export / import.
 */

import type { CrewId } from '../../cinematics/engine/types';

export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_SLOT_COUNT = 3;
export const SAVE_KEY_PREFIX = 'pelagic_save_v1_slot_';

export type BellId = 'frost' | 'lamp' | 'root' | 'storm' | 'glass' | 'forge' | 'tide';

export interface Currencies {
  shells: number;
  starIron: number;
  stories: number;
}

export interface ShipUpgrades {
  hullLevel: number; // 0..3 (+25 max HP per level)
  gunLevel: number; // 0..3 (+18% damage per level)
  lampLevel: number; // 0..3 (wider lantern range)
}

export type MealBuffId = 'warm_broth' | 'storm_chowder' | 'starlight_stew';

export interface PlayerStats {
  floesShattered: number;
  eventsCompleted: number;
  fishCaught: number;
  perfectDodges: number;
  ramsLanded: number;
  hitsTaken: number;
}

export interface SaveWaypoint {
  x: number;
  z: number;
  label: string;
}

export interface SaveDataV1 {
  version: typeof SAVE_SCHEMA_VERSION;
  updatedAt: number;
  captainName: string;
  currencies: Currencies;
  renown: number;
  crewJoined: CrewId[];
  bellsRung: BellId[];
  equippedBell: BellId;
  discoveredIslands: string[];
  seenCutscenes: string[];
  visitedOddities: string[];
  wardensSpared: string[];
  storyComplete: boolean;
  hoarfatherFreed: boolean;
  upgrades: ShipUpgrades;
  mealBuff: MealBuffId | null;
  lastPortId: string | null;
  stats: PlayerStats;
  fishLog: string[];
  activeBountyId: string | null;
  completedBounties: string[];
  logEntries: string[];
  waypoint: SaveWaypoint | null;
}

export function createDefaultSave(captainName = 'Wren Halloway'): SaveDataV1 {
  return {
    version: SAVE_SCHEMA_VERSION,
    updatedAt: Date.now(),
    captainName,
    currencies: { shells: 40, starIron: 0, stories: 0 },
    renown: 0,
    crewJoined: ['captain'],
    bellsRung: [],
    equippedBell: 'frost',
    discoveredIslands: [],
    seenCutscenes: [],
    visitedOddities: [],
    wardensSpared: [],
    storyComplete: false,
    hoarfatherFreed: false,
    upgrades: { hullLevel: 0, gunLevel: 0, lampLevel: 0 },
    mealBuff: null,
    lastPortId: null,
    stats: {
      floesShattered: 0,
      eventsCompleted: 0,
      fishCaught: 0,
      perfectDodges: 0,
      ramsLanded: 0,
      hitsTaken: 0,
    },
    fishLog: [],
    activeBountyId: 'bounty_floes',
    completedBounties: [],
    logEntries: ['Set sail into Shiverglass Reach with one lit stern lamp.'],
    waypoint: null,
  };
}

function clampInt(val: unknown, fallback: number, min = 0, max = 999999): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function cleanStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

const VALID_CREW: ReadonlySet<string> = new Set([
  'captain',
  'bran',
  'ilse',
  'pym',
  'osric',
  'kettle',
  'marisol',
  'ash',
]);

const VALID_BELLS: ReadonlySet<string> = new Set([
  'frost',
  'lamp',
  'root',
  'storm',
  'glass',
  'forge',
  'tide',
]);

/**
 * Safely migrates legacy (v0 / partial / untyped / corrupted) save payloads into SaveDataV1.
 */
export function migrateSave(raw: unknown): SaveDataV1 {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  // Support v0 legacy keys (e.g., flat `shells`, `seen`, `branJoined`)
  const currenciesObj =
    obj.currencies && typeof obj.currencies === 'object'
      ? (obj.currencies as Record<string, unknown>)
      : obj;

  const rawCrew = cleanStringArray(obj.crewJoined).filter((c): c is CrewId => VALID_CREW.has(c));
  if (!rawCrew.includes('captain')) rawCrew.unshift('captain');
  if (obj.branJoined === true && !rawCrew.includes('bran')) rawCrew.push('bran');

  const rawBells = cleanStringArray(obj.bellsRung).filter((b): b is BellId => VALID_BELLS.has(b));
  if (obj.frostBell === true && !rawBells.includes('frost')) rawBells.push('frost');

  const legacySeen = cleanStringArray(obj.seen);
  const seenCutscenes = cleanStringArray([...cleanStringArray(obj.seenCutscenes), ...legacySeen]);

  const upgradesObj =
    obj.upgrades && typeof obj.upgrades === 'object'
      ? (obj.upgrades as Record<string, unknown>)
      : {};

  const statsObj =
    obj.stats && typeof obj.stats === 'object' ? (obj.stats as Record<string, unknown>) : {};
  const mealRaw = obj.mealBuff;
  const mealBuff: MealBuffId | null =
    mealRaw === 'warm_broth' || mealRaw === 'storm_chowder' || mealRaw === 'starlight_stew'
      ? mealRaw
      : null;

  const rawWp =
    obj.waypoint && typeof obj.waypoint === 'object'
      ? (obj.waypoint as Record<string, unknown>)
      : null;
  const waypoint: SaveWaypoint | null =
    rawWp && typeof rawWp.x === 'number' && typeof rawWp.z === 'number' && typeof rawWp.label === 'string'
      ? { x: rawWp.x, z: rawWp.z, label: rawWp.label.slice(0, 32) }
      : null;

  const logEntries = cleanStringArray(obj.logEntries);

  return {
    version: SAVE_SCHEMA_VERSION,
    updatedAt: clampInt(obj.updatedAt, Date.now(), 0, 9999999999999),
    captainName:
      typeof obj.captainName === 'string' && obj.captainName.trim().length > 0
        ? obj.captainName.trim().slice(0, 28)
        : base.captainName,
    currencies: {
      shells: clampInt(currenciesObj.shells, base.currencies.shells),
      starIron: clampInt(currenciesObj.starIron, base.currencies.starIron),
      stories: clampInt(currenciesObj.stories, base.currencies.stories),
    },
    renown: clampInt(obj.renown, 0),
    crewJoined: rawCrew,
    bellsRung: rawBells,
    equippedBell:
      typeof obj.equippedBell === 'string' && VALID_BELLS.has(obj.equippedBell)
        ? (obj.equippedBell as BellId)
        : rawBells[0] ?? 'frost',
    discoveredIslands: cleanStringArray(obj.discoveredIslands),
    seenCutscenes,
    visitedOddities: cleanStringArray(obj.visitedOddities),
    wardensSpared: cleanStringArray(obj.wardensSpared),
    storyComplete: Boolean(obj.storyComplete),
    hoarfatherFreed: Boolean(obj.hoarfatherFreed),
    upgrades: {
      hullLevel: clampInt(upgradesObj.hullLevel, 0, 0, 3),
      gunLevel: clampInt(upgradesObj.gunLevel, 0, 0, 3),
      lampLevel: clampInt(upgradesObj.lampLevel, 0, 0, 3),
    },
    mealBuff,
    lastPortId: typeof obj.lastPortId === 'string' ? obj.lastPortId : null,
    stats: {
      floesShattered: clampInt(statsObj.floesShattered, 0),
      eventsCompleted: clampInt(statsObj.eventsCompleted, 0),
      fishCaught: clampInt(statsObj.fishCaught, 0),
      perfectDodges: clampInt(statsObj.perfectDodges, 0),
      ramsLanded: clampInt(statsObj.ramsLanded, 0),
      hitsTaken: clampInt(statsObj.hitsTaken, 0),
    },
    fishLog: cleanStringArray(obj.fishLog),
    activeBountyId: typeof obj.activeBountyId === 'string' ? obj.activeBountyId : 'bounty_floes',
    completedBounties: cleanStringArray(obj.completedBounties),
    logEntries: logEntries.length > 0 ? logEntries.slice(-24) : base.logEntries,
    waypoint,
  };
}

function getSlotKey(slot: number): string {
  const clamped = Math.max(0, Math.min(SAVE_SLOT_COUNT - 1, Math.floor(slot)));
  return `${SAVE_KEY_PREFIX}${clamped}`;
}

export function saveGameToSlot(data: SaveDataV1, slot = 0): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const payload: SaveDataV1 = { ...data, version: SAVE_SCHEMA_VERSION, updatedAt: Date.now() };
    window.localStorage.setItem(getSlotKey(slot), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromSlot(slot = 0): SaveDataV1 {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultSave();
    const raw = window.localStorage.getItem(getSlotKey(slot));
    if (!raw) return createDefaultSave();
    return migrateSave(JSON.parse(raw));
  } catch {
    return createDefaultSave();
  }
}

/**
 * Encodes a save to a portable ASCII code prefixed with `PEL1:` for sharing/backup.
 */
export function exportSaveCode(data: SaveDataV1): string {
  const json = JSON.stringify({ ...data, version: SAVE_SCHEMA_VERSION });
  const encoded =
    typeof btoa === 'function'
      ? btoa(unescape(encodeURIComponent(json)))
      : Buffer.from(json, 'utf8').toString('base64');
  return `PEL1:${encoded}`;
}

export function importSaveCode(code: string): SaveDataV1 | null {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('PEL1:')) return null;
    const b64 = trimmed.slice(5);
    const json =
      typeof atob === 'function'
        ? decodeURIComponent(escape(atob(b64)))
        : Buffer.from(b64, 'base64').toString('utf8');
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;
    return migrateSave(parsed);
  } catch {
    return null;
  }
}

export function getUpgradeCost(kind: 'hull' | 'gun' | 'lamp', currentLevel: number): { shells: number; starIron: number } | null {
  if (currentLevel >= 3) return null;
  const table: Record<'hull' | 'gun' | 'lamp', Array<{ shells: number; starIron: number }>> = {
    hull: [
      { shells: 35, starIron: 0 },
      { shells: 65, starIron: 1 },
      { shells: 110, starIron: 2 },
    ],
    gun: [
      { shells: 40, starIron: 0 },
      { shells: 75, starIron: 1 },
      { shells: 120, starIron: 2 },
    ],
    lamp: [
      { shells: 25, starIron: 0 },
      { shells: 55, starIron: 1 },
      { shells: 90, starIron: 1 },
    ],
  };
  return table[kind][currentLevel] ?? null;
}

export function getMaxHullFromUpgrades(upgrades: ShipUpgrades): number {
  return 100 + upgrades.hullLevel * 25;
}

export function getDamageMultiplierFromSave(save: SaveDataV1): number {
  const gunMul = 1 + save.upgrades.gunLevel * 0.18;
  const mealMul =
    save.mealBuff === 'starlight_stew'
      ? 1.22
      : save.mealBuff === 'storm_chowder'
        ? 1.15
        : save.mealBuff === 'warm_broth'
          ? 1.1
          : 1.0;
  return gunMul * mealMul;
}

export function getReloadMultiplierFromSave(save: SaveDataV1): number {
  return save.crewJoined.includes('bran') ? 0.8 : 1.0;
}
