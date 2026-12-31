/**
 * Renown, play-style epithets, and generated Notice Poster math (pure TS, no Three.js).
 */

import type { SaveDataV1 } from '../save/saveSystem';

export interface NoticePoster {
  captainName: string;
  epithet: string;
  bountyShells: number;
  tierLabel: string;
  crewCount: number;
  bellsRungCount: number;
  hullLabel: string;
  gunLabel: string;
  lampLabel: string;
}

export function computeEpithet(save: SaveDataV1): string {
  const stats = save.stats;
  if (save.bellsRung.includes('frost') && save.hoarfatherFreed) {
    return 'Ringer of the First Tide';
  }
  if (stats.perfectDodges >= 5 && stats.hitsTaken === 0) {
    return 'The Unhittable';
  }
  if (stats.ramsLanded >= 2 || stats.floesShattered >= 6) {
    return 'The Rammer';
  }
  if (save.visitedOddities.includes('keelhaven')) {
    return 'Friend of Geese';
  }
  if (save.crewJoined.includes('bran')) {
    return 'Keeper of Lights';
  }
  if (save.crewJoined.includes('ilse')) {
    return 'Chart-Breaker';
  }
  if (stats.fishCaught >= 5) {
    return 'Angler of the Drift';
  }
  return 'Stubborn Rookie';
}

export function computeRenownTier(renown: number): string {
  if (renown >= 180) return 'Sovereign of the Reach';
  if (renown >= 110) return 'Hush Most Wanted';
  if (renown >= 60) return 'Horizon Chaser';
  if (renown >= 25) return 'Known Captain';
  return 'Uncharted Crew';
}

export function buildNoticePoster(save: SaveDataV1): NoticePoster {
  const bountyShells = Math.max(
    100,
    Math.round(
      100 +
        save.renown * 8 +
        save.bellsRung.length * 450 +
        save.currencies.stories * 75 +
        save.crewJoined.length * 60,
    ),
  );
  return {
    captainName: save.captainName,
    epithet: computeEpithet(save),
    bountyShells,
    tierLabel: computeRenownTier(save.renown),
    crewCount: save.crewJoined.length,
    bellsRungCount: save.bellsRung.length,
    hullLabel: save.upgrades.hullLevel > 0 ? `Reinforced Lv.${save.upgrades.hullLevel}` : 'Stock Timber',
    gunLabel: save.upgrades.gunLevel > 0 ? `Heavy Deck Lv.${save.upgrades.gunLevel}` : 'Standard Brass',
    lampLabel: save.upgrades.lampLevel > 0 ? `Beacon Lens Lv.${save.upgrades.lampLevel}` : 'Warm Stern Lamp',
  };
}
