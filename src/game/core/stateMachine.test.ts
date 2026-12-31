import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateMachine, isPlayableState, transitionGameState } from './stateMachine';

test('state machine transitions cleanly across voyage, combat, pause, gameover, and retry', () => {
  const sm = createStateMachine('title');
  assert.equal(sm.state, 'title');
  assert.equal(isPlayableState(sm.state), false);

  // Cannot pause or enter combat from title directly
  assert.equal(transitionGameState(sm, 'PAUSE'), 'title');
  assert.equal(transitionGameState(sm, 'ENTER_COMBAT'), 'title');

  // Start voyage
  assert.equal(transitionGameState(sm, 'START_VOYAGE'), 'sailing');
  assert.equal(isPlayableState(sm.state), true);

  // Enter combat, pause, resume returns to combat
  assert.equal(transitionGameState(sm, 'ENTER_COMBAT'), 'combat');
  assert.equal(transitionGameState(sm, 'PAUSE'), 'paused');
  assert.equal(transitionGameState(sm, 'RESUME'), 'combat');

  // Dismiss monster while paused updates returnState
  transitionGameState(sm, 'PAUSE');
  transitionGameState(sm, 'EXIT_COMBAT');
  assert.equal(transitionGameState(sm, 'RESUME'), 'sailing');

  // Sink during combat -> gameover -> repair returns to combat
  transitionGameState(sm, 'ENTER_COMBAT');
  assert.equal(transitionGameState(sm, 'PLAYER_SUNK'), 'gameover');
  assert.equal(transitionGameState(sm, 'REPAIR_AND_RETRY'), 'combat');

  // Return to title resets cleanly
  assert.equal(transitionGameState(sm, 'RETURN_TITLE'), 'title');
});

test('cutscene and port states pause gameplay input cleanly', () => {
  const sm = createStateMachine('sailing');
  assert.equal(transitionGameState(sm, 'OPEN_PORT'), 'port');
  assert.equal(isPlayableState(sm.state), false);
  assert.equal(transitionGameState(sm, 'LEAVE_PORT'), 'sailing');

  assert.equal(transitionGameState(sm, 'START_CUTSCENE'), 'cutscene');
  assert.equal(isPlayableState(sm.state), false);
  assert.equal(transitionGameState(sm, 'END_CUTSCENE'), 'sailing');

  // Booting directly into ?cine=<id> still exits cleanly to sailing on END_CUTSCENE
  const directCine = createStateMachine('cutscene');
  assert.equal(transitionGameState(directCine, 'END_CUTSCENE'), 'sailing');
});
