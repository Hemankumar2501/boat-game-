import type { GameState } from './stateMachine';

export type InputAction =
  | 'start'
  | 'toggle_pause'
  | 'toggle_mute'
  | 'toggle_settings'
  | 'toggle_chart'
  | 'cycle_camera'
  | 'cycle_time'
  | 'cycle_weather'
  | 'horn'
  | 'fire'
  | 'fire_port'
  | 'fire_starboard'
  | 'cine_advance'
  | 'reset'
  | 'repair';

export interface HeldBoatControls {
  throttle: number;
  steer: number;
  boost: boolean;
  brace?: boolean;
}

/**
 * Single authoritative keyboard & action router shared by the entire app.
 * Routes keys strictly by the active GameState so no canvas or modal duplicates listeners.
 */
export function resolveKeyDownAction(
  code: string,
  state: GameState,
  repeat: boolean,
): InputAction | null {
  if (state === 'title') {
    if (!repeat && (code === 'Enter' || code === 'Space')) return 'start';
    if (!repeat && code === 'KeyM') return 'toggle_mute';
    return null;
  }

  if (state === 'gameover') {
    if (!repeat && (code === 'Enter' || code === 'KeyR')) return 'repair';
    if (!repeat && (code === 'Escape' || code === 'KeyP')) return 'toggle_pause';
    if (!repeat && code === 'KeyM') return 'toggle_mute';
    return null;
  }

  if (state === 'cutscene') {
    if (!repeat && (code === 'Enter' || code === 'Space')) return 'cine_advance';
    if (!repeat && code === 'KeyM') return 'toggle_mute';
    return null;
  }

  if (state === 'port') {
    if (!repeat && (code === 'Escape' || code === 'KeyP')) return 'toggle_pause';
    if (!repeat && code === 'KeyM') return 'toggle_mute';
    return null;
  }

  if (state === 'paused') {
    if (!repeat && (code === 'Escape' || code === 'KeyP')) return 'toggle_pause';
    if (!repeat && code === 'KeyM') return 'toggle_mute';
    return null;
  }

  // Active gameplay: sailing | combat
  if (repeat) return null;

  switch (code) {
    case 'Escape':
    case 'KeyP':
      return 'toggle_pause';
    case 'KeyM':
      return 'toggle_mute';
    case 'KeyH':
      return 'toggle_settings';
    case 'KeyJ':
      return 'toggle_chart';
    case 'KeyC':
      return 'cycle_camera';
    case 'KeyV':
      return 'cycle_time';
    case 'KeyG':
      return 'cycle_weather';
    case 'Space':
      return 'horn';
    case 'KeyF':
      return 'fire';
    case 'KeyQ':
      return 'fire_port';
    case 'KeyE':
      return 'fire_starboard';
    case 'KeyR':
      return 'reset';
    default:
      return null;
  }
}

export function shouldPreventDefaultKey(code: string): boolean {
  return (
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight' ||
    code === 'Space'
  );
}

/**
 * Computes unified boat movement input from held keys + touch state without allocating.
 */
export function sampleHeldControls(
  keys: ReadonlySet<string>,
  touch: HeldBoatControls,
  state: GameState,
  out: HeldBoatControls,
): HeldBoatControls {
  if (state !== 'sailing' && state !== 'combat') {
    out.throttle = 0;
    out.steer = 0;
    out.boost = false;
    out.brace = false;
    return out;
  }

  const kbThrottle =
    (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const kbSteer =
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
    (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const kbBoost = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const kbBrace = keys.has('ControlLeft') || keys.has('ControlRight');

  out.throttle = Math.max(-1, Math.min(1, kbThrottle + touch.throttle));
  out.steer = Math.max(-1, Math.min(1, kbSteer + touch.steer));
  out.boost = kbBoost || touch.boost;
  out.brace = kbBrace || Boolean(touch.brace);
  return out;
}

export interface InputRouterCallbacks {
  getState: () => GameState;
  onAction: (action: InputAction) => void;
  onKeyUp?: (code: string) => void;
  onUserInteract?: () => void;
}

export interface InputRouter {
  keys: Set<string>;
  touch: HeldBoatControls;
  setTouch: (throttle: number, steer: number, boost: boolean, brace?: boolean) => void;
  clear: () => void;
  dispose: () => void;
}

/**
 * Mounts the app's single global keyboard listener, routing events cleanly by GameState.
 */
export function createInputRouter(callbacks: InputRouterCallbacks): InputRouter {
  const keys = new Set<string>();
  const touch: HeldBoatControls = { throttle: 0, steer: 0, boost: false, brace: false };

  const clear = () => {
    keys.clear();
    touch.throttle = 0;
    touch.steer = 0;
    touch.boost = false;
    touch.brace = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // Ignore typing inside form inputs (e.g., future captain name field)
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }

    if (shouldPreventDefaultKey(e.code)) {
      e.preventDefault();
    }

    // Add held key BEFORE dispatching so charge-on-hold (`F`) works cleanly
    keys.add(e.code);
    const state = callbacks.getState();
    const action = resolveKeyDownAction(e.code, state, e.repeat);
    if (action) {
      callbacks.onUserInteract?.();
      callbacks.onAction(action);
      return;
    }

    if (state === 'sailing' || state === 'combat') {
      callbacks.onUserInteract?.();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    callbacks.onKeyUp?.(e.code);
  };

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);

  return {
    keys,
    touch,
    setTouch: (throttle, steer, boost, brace = false) => {
      touch.throttle = throttle;
      touch.steer = steer;
      touch.boost = boost;
      touch.brace = brace;
      callbacks.onUserInteract?.();
    },
    clear,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      clear();
    },
  };
}
