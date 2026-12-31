import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../save/saveSystem';
import {
  BOUNTY_CONTRACTS,
  FISH_SPECIES,
  getBountyProgress,
  rollFishCatch,
} from './activities';

test('fish catalog contains exactly 30 unique original species', () => {
  assert.equal(FISH_SPECIES.length, 30);
  const ids = new Set(FISH_SPECIES.map((f) => f.id));
  assert.equal(ids.size, 30);
  assert.equal(rollFishCatch(() => 0.1).rarity, 'common');
  assert.equal(rollFishCatch(() => 0.72).rarity, 'rare');
  assert.equal(rollFishCatch(() => 0.96).rarity, 'legendary');
});

test('bounty progress tracks floes, events, and Hoarfather cleanly', () => {
  const save = createDefaultSave();
  save.stats.floesShattered = 3;
  save.stats.eventsCompleted = 2;
  assert.equal(getBountyProgress(BOUNTY_CONTRACTS[0], save), 3);
  assert.equal(getBountyProgress(BOUNTY_CONTRACTS[1], save), 2);
  assert.equal(getBountyProgress(BOUNTY_CONTRACTS[2], save), 0);

  save.hoarfatherFreed = true;
  assert.equal(getBountyProgress(BOUNTY_CONTRACTS[2], save), 1);
});
