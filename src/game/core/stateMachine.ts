/**
 * Single authoritative game state machine (pure TS, no Three.js/DOM imports).
 * Replaces ad-hoc phase booleans with one transition-validated state:
 * title | sailing | combat | cutscene | port | paused | gameover
 */

export type GameState =
  | 'title'
  | 'sailing'
  | 'combat'
  | 'cutscene'
  | 'port'
  | 'paused'
  | 'gameover';

export type GameStateEvent =
  | 'START_VOYAGE'
  | 'ENTER_COMBAT'
  | 'EXIT_COMBAT'
  | 'START_CUTSCENE'
  | 'END_CUTSCENE'
  | 'OPEN_PORT'
  | 'LEAVE_PORT'
  | 'PAUSE'
  | 'RESUME'
  | 'PLAYER_SUNK'
  | 'REPAIR_AND_RETRY'
  | 'RETURN_TITLE';

export interface GameStateMachine {
  state: GameState;
  /** Remembered active play state when entering pause or cutscene. */
  returnState: Exclude<GameState, 'paused'>;
}

export function createStateMachine(initial: GameState = 'title'): GameStateMachine {
  return {
    state: initial,
    returnState: initial === 'paused' || initial === 'cutscene' ? 'sailing' : initial,
  };
}

export function isPlayableState(state: GameState): boolean {
  return state === 'sailing' || state === 'combat';
}

export function isSimulationRunning(state: GameState): boolean {
  return state === 'sailing' || state === 'combat' || state === 'title' || state === 'cutscene';
}

export function transitionGameState(
  sm: GameStateMachine,
  event: GameStateEvent,
): GameState {
  const cur = sm.state;

  switch (event) {
    case 'START_VOYAGE':
      if (cur === 'title') {
        sm.state = 'sailing';
        sm.returnState = 'sailing';
      }
      break;

    case 'ENTER_COMBAT':
      if (cur === 'sailing') {
        sm.state = 'combat';
        sm.returnState = 'combat';
      } else if (cur === 'paused' && sm.returnState === 'sailing') {
        sm.returnState = 'combat';
      }
      break;

    case 'EXIT_COMBAT':
      if (cur === 'combat') {
        sm.state = 'sailing';
        sm.returnState = 'sailing';
      } else if (cur === 'paused' && sm.returnState === 'combat') {
        sm.returnState = 'sailing';
      } else if (cur === 'gameover') {
        sm.returnState = 'sailing';
      }
      break;

    case 'START_CUTSCENE':
      if (cur === 'title' || cur === 'sailing' || cur === 'combat' || cur === 'port') {
        sm.returnState = cur;
        sm.state = 'cutscene';
      }
      break;

    case 'END_CUTSCENE':
      if (cur === 'cutscene') {
        sm.state =
          sm.returnState === 'title' || sm.returnState === 'cutscene'
            ? 'sailing'
            : sm.returnState;
        sm.returnState = sm.state;
      }
      break;

    case 'OPEN_PORT':
      if (cur === 'sailing') {
        sm.returnState = 'sailing';
        sm.state = 'port';
      }
      break;

    case 'LEAVE_PORT':
      if (cur === 'port') {
        sm.state = 'sailing';
        sm.returnState = 'sailing';
      }
      break;

    case 'PAUSE':
      if (cur === 'sailing' || cur === 'combat' || cur === 'cutscene' || cur === 'port') {
        sm.returnState = cur;
        sm.state = 'paused';
      }
      break;

    case 'RESUME':
      if (cur === 'paused') {
        sm.state = sm.returnState;
      }
      break;

    case 'PLAYER_SUNK':
      if (cur === 'sailing' || cur === 'combat') {
        sm.returnState = cur;
        sm.state = 'gameover';
      }
      break;

    case 'REPAIR_AND_RETRY':
      if (cur === 'gameover') {
        sm.state = sm.returnState === 'combat' ? 'combat' : 'sailing';
        sm.returnState = sm.state;
      }
      break;

    case 'RETURN_TITLE':
      sm.state = 'title';
      sm.returnState = 'title';
      break;
  }

  return sm.state;
}
