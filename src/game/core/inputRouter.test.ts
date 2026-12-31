import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveKeyDownAction, sampleHeldControls } from './inputRouter';

test('input router routes keys strictly by GameState', () => {
  assert.equal(resolveKeyDownAction('Enter', 'title', false), 'start');
  assert.equal(resolveKeyDownAction('Space', 'title', false), 'start');
  assert.equal(resolveKeyDownAction('KeyF', 'title', false), null);
  assert.equal(resolveKeyDownAction('Escape', 'title', false), null);

  assert.equal(resolveKeyDownAction('Space', 'sailing', false), 'horn');
  assert.equal(resolveKeyDownAction('KeyF', 'combat', false), 'fire');
  assert.equal(resolveKeyDownAction('KeyQ', 'combat', false), 'fire_port');
  assert.equal(resolveKeyDownAction('KeyE', 'combat', false), 'fire_starboard');
  assert.equal(resolveKeyDownAction('KeyC', 'sailing', false), 'cycle_camera');
  assert.equal(resolveKeyDownAction('KeyJ', 'sailing', false), 'toggle_chart');
  assert.equal(resolveKeyDownAction('KeyF', 'paused', false), null);
  assert.equal(resolveKeyDownAction('Escape', 'paused', false), 'toggle_pause');
  assert.equal(resolveKeyDownAction('KeyR', 'gameover', false), 'repair');
  assert.equal(resolveKeyDownAction('Space', 'cutscene', false), 'cine_advance');
  assert.equal(resolveKeyDownAction('Enter', 'cutscene', false), 'cine_advance');
  assert.equal(resolveKeyDownAction('KeyM', 'cutscene', false), 'toggle_mute');
  // Repeat keydowns never trigger one-shot actions
  assert.equal(resolveKeyDownAction('Space', 'sailing', true), null);
});

test('sampleHeldControls zeros movement outside sailing/combat', () => {
  const keys = new Set(['KeyW', 'KeyD', 'ShiftLeft']);
  const touch = { throttle: 0.5, steer: -0.2, boost: false };
  const out = { throttle: 0, steer: 0, boost: false, brace: false };

  sampleHeldControls(keys, touch, 'paused', out);
  assert.deepEqual(out, { throttle: 0, steer: 0, boost: false, brace: false });

  sampleHeldControls(keys, touch, 'combat', out);
  assert.equal(out.throttle, 1);
  assert.equal(out.steer, 0.8);
  assert.equal(out.boost, true);
  assert.equal(out.brace, false);

  keys.add('ControlLeft');
  sampleHeldControls(keys, touch, 'combat', out);
  assert.equal(out.brace, true);
});
