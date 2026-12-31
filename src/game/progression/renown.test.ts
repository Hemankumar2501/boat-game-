import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSave } from '../save/saveSystem';
import { buildNoticePoster, computeEpithet, computeRenownTier } from './renown';

test('epithet reflects player deeds and Notice Poster scales bounty cleanly', () => {
  const save = createDefaultSave('Wren');
  assert.equal(computeEpithet(save), 'Stubborn Rookie');
  assert.equal(computeRenownTier(0), 'Uncharted Crew');

  save.visitedOddities.push('keelhaven');
  assert.equal(computeEpithet(save), 'Friend of Geese');

  save.stats.floesShattered = 7;
  assert.equal(computeEpithet(save), 'The Rammer');

  save.stats.perfectDodges = 5;
  save.stats.hitsTaken = 0;
  assert.equal(computeEpithet(save), 'The Unhittable');

  save.hoarfatherFreed = true;
  save.bellsRung.push('frost');
  save.renown = 125;
  const poster = buildNoticePoster(save);
  assert.equal(poster.epithet, 'Ringer of the First Tide');
  assert.equal(poster.tierLabel, 'Hush Most Wanted');
  assert.ok(poster.bountyShells > 1200);
});
