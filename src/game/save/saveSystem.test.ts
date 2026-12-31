import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSave,
  exportSaveCode,
  getDamageMultiplierFromSave,
  getMaxHullFromUpgrades,
  getReloadMultiplierFromSave,
  importSaveCode,
  migrateSave,
  SAVE_SCHEMA_VERSION,
} from './saveSystem';

test('migrateSave upgrades v0 flat saves and enforces captain + bounds', () => {
  const legacy = {
    shells: 145,
    starIron: 2,
    stories: 1,
    seen: ['opening_bell'],
    branJoined: true,
    frostBell: true,
    upgrades: { hullLevel: 99, gunLevel: -3, lampLevel: 2 },
    renown: 'bad',
  };
  const migrated = migrateSave(legacy);
  assert.equal(migrated.version, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.currencies.shells, 145);
  assert.equal(migrated.currencies.starIron, 2);
  assert.equal(migrated.renown, 0);
  assert.deepEqual(migrated.crewJoined, ['captain', 'bran']);
  assert.deepEqual(migrated.bellsRung, ['frost']);
  assert.deepEqual(migrated.seenCutscenes, ['opening_bell']);
  assert.equal(migrated.upgrades.hullLevel, 3);
  assert.equal(migrated.upgrades.gunLevel, 0);
  assert.equal(migrated.upgrades.lampLevel, 2);
  assert.equal(getMaxHullFromUpgrades(migrated.upgrades), 175);
  assert.equal(getReloadMultiplierFromSave(migrated), 0.8);
});

test('migrateSave recovers safely from corrupt or null values', () => {
  const fromNull = migrateSave(null);
  assert.equal(fromNull.captainName, 'Wren Halloway');
  assert.equal(fromNull.currencies.shells, 40);
  assert.deepEqual(fromNull.crewJoined, ['captain']);

  const fromArray = migrateSave([1, 2, 3]);
  assert.equal(fromArray.version, SAVE_SCHEMA_VERSION);
});

test('exportSaveCode and importSaveCode roundtrip cleanly and reject invalid codes', () => {
  const original = createDefaultSave('Captain Mira');
  original.currencies.shells = 220;
  original.currencies.starIron = 3;
  original.crewJoined.push('bran');
  original.bellsRung.push('frost');
  original.mealBuff = 'warm_broth';
  original.upgrades.gunLevel = 2;

  const code = exportSaveCode(original);
  assert.ok(code.startsWith('PEL1:'));
  const restored = importSaveCode(code);
  assert.ok(restored !== null);
  assert.equal(restored.captainName, 'Captain Mira');
  assert.equal(restored.currencies.shells, 220);
  assert.equal(restored.currencies.starIron, 3);
  assert.ok(restored.crewJoined.includes('bran'));
  assert.ok(restored.bellsRung.includes('frost'));
  assert.ok(getDamageMultiplierFromSave(restored) > 1.4);

  assert.equal(importSaveCode('NOT_A_VALID_CODE'), null);
  assert.equal(importSaveCode('PEL1:%%%broken%%%'), null);
});
