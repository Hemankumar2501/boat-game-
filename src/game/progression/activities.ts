/**
 * Side activities data & pure helpers:
 * - 30 original pelagic & Shiverglass fish species
 * - Selectable bounty contracts (players choose their own next goal)
 * - Mother Pym's meal menu
 */

import type { SaveDataV1 } from '../save/saveSystem';

export interface FishSpecies {
  id: string;
  name: string;
  rarity: 'common' | 'rare' | 'legendary';
  shells: number;
  note: string;
}

export const FISH_SPECIES: FishSpecies[] = [
  { id: 'frost_sprat', name: 'Frost Sprat', rarity: 'common', shells: 5, note: 'Tastes faintly of mint and brine.' },
  { id: 'lantern_minnow', name: 'Lantern Minnow', rarity: 'common', shells: 6, note: 'Blinks once when pulled aboard.' },
  { id: 'keel_herring', name: 'Keel Herring', rarity: 'common', shells: 5, note: 'Follows noisy hulls for miles.' },
  { id: 'salt_perch', name: 'Salt Perch', rarity: 'common', shells: 6, note: 'Easy catch near timber docks.' },
  { id: 'tin_smelt', name: 'Tin Smelt', rarity: 'common', shells: 5, note: 'Scales shine like old coins.' },
  { id: 'drift_mackerel', name: 'Drift Mackerel', rarity: 'common', shells: 7, note: 'Swims strictly in uneven lines.' },
  { id: 'ice_dace', name: 'Ice Dace', rarity: 'common', shells: 6, note: 'Prefers the shadow of floes.' },
  { id: 'harbor_cod', name: 'Harbor Cod', rarity: 'common', shells: 7, note: 'Keelhaven staple soup fish.' },
  { id: 'ash_mullet', name: 'Ash Mullet', rarity: 'common', shells: 6, note: 'Gray as a Hush oar.' },
  { id: 'bell_shiner', name: 'Bell Shiner', rarity: 'common', shells: 8, note: 'Hums slightly in a bucket.' },
  { id: 'cloud_flounder', name: 'Cloud Flounder', rarity: 'common', shells: 7, note: 'Flat enough to hide under kelp.' },
  { id: 'glass_bleak', name: 'Glass Bleak', rarity: 'common', shells: 8, note: 'Nearly transparent in noon sun.' },
  { id: 'copper_gudgeon', name: 'Copper Gudgeon', rarity: 'common', shells: 6, note: 'Favorite snack of harbor geese.' },
  { id: 'squall_sardine', name: 'Squall Sardine', rarity: 'common', shells: 7, note: 'Bites hardest just before rain.' },
  { id: 'oar_eel', name: 'Oar Eel', rarity: 'common', shells: 8, note: 'Knots itself around anchor rope.' },
  { id: 'pale_haddock', name: 'Pale Haddock', rarity: 'common', shells: 7, note: 'Mild, flaky, Pym-approved.' },
  { id: 'shiver_trout', name: 'Shiver Trout', rarity: 'rare', shells: 14, note: 'Fins crackle with frost crystals.' },
  { id: 'ember_bream', name: 'Ember Bream', rarity: 'rare', shells: 15, note: 'Warm belly even in ice water.' },
  { id: 'quill_gar', name: 'Quill Gar', rarity: 'rare', shells: 16, note: 'Leaves faint ink trails behind.' },
  { id: 'goose_pike', name: 'Goose Pike', rarity: 'rare', shells: 14, note: 'Mayor Honk claims ownership of all of them.' },
  { id: 'amber_ray', name: 'Amber Ray', rarity: 'rare', shells: 18, note: 'Glides beneath stern lanterns at dusk.' },
  { id: 'mirror_carp', name: 'Mirror Carp', rarity: 'rare', shells: 17, note: 'Reflects the sky from last Tuesday.' },
  { id: 'chime_bass', name: 'Chime Bass', rarity: 'rare', shells: 16, note: 'Scales ring when tapped together.' },
  { id: 'storm_snapper', name: 'Storm Snapper', rarity: 'rare', shells: 18, note: 'Static buzzes along its dorsal fin.' },
  { id: 'cinder_skate', name: 'Cinder Skate', rarity: 'rare', shells: 16, note: 'Sings low notes near lava vents.' },
  { id: 'brass_gurnard', name: 'Brass Gurnard', rarity: 'rare', shells: 19, note: 'Looks suspiciously forged.' },
  { id: 'hoar_salmon', name: 'Hoar Salmon', rarity: 'legendary', shells: 34, note: 'Leaps straight over drifting ice arches.' },
  { id: 'drowned_koi', name: 'Drowned-Bell Koi', rarity: 'legendary', shells: 38, note: 'Old sailors release these for luck.' },
  { id: 'aurora_marlin', name: 'Aurora Marlin', rarity: 'legendary', shells: 42, note: 'Trails pale green ribbons through dark water.' },
  { id: 'first_tide_sturgeon', name: 'First-Tide Sturgeon', rarity: 'legendary', shells: 50, note: 'Rumored older than the seven bells.' },
];

export function rollFishCatch(rng: () => number = Math.random): FishSpecies {
  const r = rng();
  const pool =
    r >= 0.92
      ? FISH_SPECIES.filter((f) => f.rarity === 'legendary')
      : r >= 0.65
        ? FISH_SPECIES.filter((f) => f.rarity === 'rare')
        : FISH_SPECIES.filter((f) => f.rarity === 'common');
  return pool[Math.floor(rng() * pool.length)];
}

export interface BountyDef {
  id: 'bounty_floes' | 'bounty_events' | 'bounty_hoarfather';
  title: string;
  description: string;
  target: number;
  rewardShells: number;
  rewardStarIron: number;
  rewardRenown: number;
}

export const BOUNTY_CONTRACTS: BountyDef[] = [
  {
    id: 'bounty_floes',
    title: 'Clear the Drift',
    description: 'Ram & shatter 4 drifting ice floes at speed.',
    target: 4,
    rewardShells: 35,
    rewardStarIron: 0,
    rewardRenown: 15,
  },
  {
    id: 'bounty_events',
    title: 'Chart the Reach',
    description: 'Resolve 2 sea encounters from the horizon.',
    target: 2,
    rewardShells: 45,
    rewardStarIron: 1,
    rewardRenown: 20,
  },
  {
    id: 'bounty_hoarfather',
    title: 'Quiet the Keeper',
    description: 'Free the Hoarfather at The Glass Sanctum.',
    target: 1,
    rewardShells: 90,
    rewardStarIron: 2,
    rewardRenown: 40,
  },
];

export function getBountyProgress(bounty: BountyDef, save: SaveDataV1): number {
  if (bounty.id === 'bounty_floes') return Math.min(bounty.target, save.stats.floesShattered);
  if (bounty.id === 'bounty_events') return Math.min(bounty.target, save.stats.eventsCompleted);
  return save.hoarfatherFreed ? 1 : 0;
}

export interface MealDef {
  id: 'warm_broth' | 'storm_chowder' | 'starlight_stew';
  name: string;
  effect: string;
  requiresPym: boolean;
  shellsCost: number;
}

export const MEALS_MENU: MealDef[] = [
  {
    id: 'warm_broth',
    name: 'Salted Kelp Broth',
    effect: 'Full hull rest + 10% cannon punch',
    requiresPym: false,
    shellsCost: 0,
  },
  {
    id: 'storm_chowder',
    name: 'Storm Chowder',
    effect: 'Full hull rest + 15% cannon punch',
    requiresPym: true,
    shellsCost: 12,
  },
  {
    id: 'starlight_stew',
    name: 'Starlight Stew',
    effect: 'Full hull rest + 22% cannon punch',
    requiresPym: true,
    shellsCost: 24,
  },
];
