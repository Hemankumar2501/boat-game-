/**
 * Pure TypeScript cutscene schema matching docs/GAME_BIBLE.md Section 8.
 * Zero Three.js or DOM imports so engine logic runs cleanly in Node unit tests.
 */

export type Vec3 = [number, number, number];

export type EaseKind = 'linear' | 'inOut' | 'outExpo' | 'snap';

export type Mood = 'neutral' | 'joy' | 'fury' | 'shock' | 'sorrow' | 'smug';

export type CrewId =
  | 'captain'
  | 'bran'
  | 'ilse'
  | 'pym'
  | 'osric'
  | 'kettle'
  | 'marisol'
  | 'ash';

export type OverlayKind =
  | 'none'
  | 'ink'
  | 'speedlines'
  | 'flash'
  | 'titlecard'
  | 'memory';

export type CineEventType =
  | 'sound'
  | 'vfx'
  | 'anim'
  | 'weather'
  | 'time'
  | 'slowmo'
  | 'memory_stage'
  | 'gull_steal'
  | 'silence';

export interface CineEvent {
  at: number; // seconds from start of shot
  type: CineEventType;
  data?: unknown;
}

export interface GameEvent {
  type: string;
  data?: Record<string, unknown>;
}

export interface ShotCamera {
  from: Vec3;
  to: Vec3;
  lookFrom: Vec3;
  lookTo: Vec3;
  anchor: 'ship' | 'boss' | 'world' | 'chase_handover' | string;
  fov?: [number, number];
  ease?: EaseKind;
  shake?: number;
}

export interface ShotLine {
  who: CrewId | string;
  mood: Mood;
  text: string;
}

export interface Shot {
  id: string;
  label: string;
  duration: number;
  camera: ShotCamera;
  line?: ShotLine;
  events?: CineEvent[];
  overlay?: OverlayKind;
  memoryStage?: 'black_bell' | 'seven_towers' | 'chains_snap' | 'title_wake';
  waitForInput?: boolean;
  /** Optional ship helm/sail posture hint for comedic/dramatic staging. */
  shipRollBias?: number;
}

export interface Cutscene {
  id: string;
  title: string;
  once: boolean;
  shots: Shot[];
  onEnd: GameEvent[];
}

export interface CameraSample {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  shake: number;
  anchor: string;
  overlay: OverlayKind;
  memoryStage: Shot['memoryStage'];
  shipRollBias: number;
}

export interface CutsceneSnapshot {
  active: boolean;
  cutsceneId: string | null;
  cutsceneTitle: string;
  shotIndex: number;
  shotCount: number;
  shotId: string;
  shotLabel: string;
  shotTime: number;
  shotDuration: number;
  globalTime: number;
  totalDuration: number;
  paused: boolean;
  waitingForInput: boolean;
  skipHoldProgress: number; // 0..1 (1.0 triggers skip)
  overlay: OverlayKind;
  memoryStage: Shot['memoryStage'];
  line: ShotLine | null;
  visibleChars: number;
  lineComplete: boolean;
  gullActive: boolean;
  silenceActive: boolean;
  flashAlpha: number;
  barProgress: number; // 0..1 (slides in/out over 0.4s)
}

export interface CutscenePlayer {
  cutscene: Cutscene | null;
  active: boolean;
  shotIndex: number;
  shotTime: number;
  globalTime: number;
  paused: boolean;
  waitingForInput: boolean;
  skipHoldTimer: number;
  barProgress: number;
  gullActive: boolean;
  silenceActive: boolean;
  flashAlpha: number;
  firedShotEventKeys: Set<string>;
  onEndExecuted: boolean;
  pendingCineEvents: CineEvent[];
  pendingGameEvents: GameEvent[];
  seenIds: Set<string>;
}
