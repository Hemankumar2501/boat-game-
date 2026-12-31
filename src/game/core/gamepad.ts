/**
 * Zero-dependency Gamepad API poller with subtle rumble support.
 * Maps standard Xbox / PlayStation layout cleanly into Pelagic controls.
 */

export interface GamepadSample {
  connected: boolean;
  throttle: number;
  steer: number;
  boost: boolean;
  brace: boolean;
  fireBowPressed: boolean;
  firePortPressed: boolean;
  fireStarboardPressed: boolean;
  hornPressed: boolean;
  pausePressed: boolean;
}

const DEADZONE = 0.18;

function applyDeadzone(v: number): number {
  if (Math.abs(v) < DEADZONE) return 0;
  return (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE);
}

export function createGamepadPoller() {
  const prevButtons = new Map<number, boolean>();

  const edge = (idx: number, pressed: boolean): boolean => {
    const was = prevButtons.get(idx) ?? false;
    prevButtons.set(idx, pressed);
    return pressed && !was;
  };

  return {
    poll(): GamepadSample {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
        return {
          connected: false,
          throttle: 0,
          steer: 0,
          boost: false,
          brace: false,
          fireBowPressed: false,
          firePortPressed: false,
          fireStarboardPressed: false,
          hornPressed: false,
          pausePressed: false,
        };
      }

      const pads = navigator.getGamepads();
      const pad = pads.find((p) => p && p.connected) ?? null;
      if (!pad) {
        return {
          connected: false,
          throttle: 0,
          steer: 0,
          boost: false,
          brace: false,
          fireBowPressed: false,
          firePortPressed: false,
          fireStarboardPressed: false,
          hornPressed: false,
          pausePressed: false,
        };
      }

      const btn = (i: number) => Boolean(pad.buttons[i]?.pressed);
      const steer = applyDeadzone(pad.axes[0] ?? 0);
      const throttle = -applyDeadzone(pad.axes[1] ?? 0);

      return {
        connected: true,
        throttle,
        steer,
        boost: (pad.buttons[7]?.value ?? 0) > 0.35 || btn(1), // RT or B
        brace: (pad.buttons[6]?.value ?? 0) > 0.35, // LT
        hornPressed: edge(0, btn(0)), // A
        fireBowPressed: edge(2, btn(2)), // X
        firePortPressed: edge(4, btn(4)), // LB
        fireStarboardPressed: edge(5, btn(5)), // RB
        pausePressed: edge(9, btn(9)), // Start
      };
    },
    rumble(durationMs = 140, strong = 0.45, weak = 0.3): void {
      try {
        if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
        const pad = navigator.getGamepads().find((p) => p && p.connected);
        const haptics = (pad as unknown as { vibrationActuator?: { playEffect?: (type: string, opts: Record<string, number>) => Promise<void> } } | null)?.vibrationActuator;
        if (haptics?.playEffect) {
          void haptics
            .playEffect('dual-rumble', {
              startDelay: 0,
              duration: durationMs,
              weakMagnitude: weak,
              strongMagnitude: strong,
            })
            .catch(() => {});
        }
      } catch {
        // Ignore browsers without gamepad haptics
      }
    },
  };
}
