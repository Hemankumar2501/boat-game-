/**
 * Phase 6 Cutscenes (docs/GAME_BIBLE.md Section 8):
 * - Cutscene 8: "What the Admiral Saw" (admiral_vision)
 * - Cutscene 11: "All Hands" (all_hands — echoes spared Wardens)
 * - Cutscene 12: "The First Shore" (first_shore — finale ending!)
 */

import type { Cutscene } from '../engine/types';

export const ADMIRAL_VISION_CUTSCENE: Cutscene = {
  id: 'admiral_vision',
  title: 'What the Admiral Saw',
  once: true,
  shots: [
    {
      id: 'c8_s1_memory',
      label: 'The Horizon Opens One Eye',
      duration: 6.5,
      overlay: 'memory',
      memoryStage: 'black_bell',
      camera: {
        from: [0, 12, 26],
        to: [0, 9, 20],
        lookFrom: [0, 2, -10],
        lookTo: [0, 3, -16],
        anchor: 'ship',
        fov: [52, 48],
      },
      events: [{ at: 0.4, type: 'sound', data: 'opening_bell' }],
    },
    {
      id: 'c8_s2_ash_speaks',
      label: 'Why We Wrapped the Bells',
      duration: 6.5,
      overlay: 'none',
      line: {
        who: 'ash',
        mood: 'sorrow',
        text: 'One bell woke it when I was a boy. Silence felt safer than losing everything.',
      },
      camera: {
        from: [4.0, 5.8, 8.0],
        to: [0, 7.0, 21.8],
        lookFrom: [0, 4.0, -4.0],
        lookTo: [0, 3.4, -8.5],
        anchor: 'chase_handover',
        fov: [48, 54],
      },
    },
  ],
  onEnd: [
    { type: 'mark_seen', data: { id: 'admiral_vision' } },
    { type: 'handover_sailing' },
  ],
};

export const ALL_HANDS_CUTSCENE: Cutscene = {
  id: 'all_hands',
  title: 'All Hands',
  once: true,
  shots: [
    {
      id: 'c11_s1_fleet',
      label: 'Ships on the Horizon',
      duration: 6.0,
      overlay: 'none',
      line: {
        who: 'bran',
        mood: 'joy',
        text: 'Look ahead, Captain. Every harbor we lit brought its lanterns!',
      },
      camera: {
        from: [-8.0, 9.0, 20.0],
        to: [6.0, 8.0, 16.0],
        lookFrom: [0, 3.5, -24],
        lookTo: [0, 3.5, -28],
        anchor: 'ship',
        fov: [54, 50],
      },
      events: [{ at: 0.3, type: 'sound', data: 'horn' }],
    },
    {
      id: 'c11_s2_ilse',
      label: 'Wardens Unwrap Their Bells',
      duration: 6.0,
      overlay: 'none',
      line: {
        who: 'ilse',
        mood: 'smug',
        text: "Even the Hush unwrapped their cloth. Guess you don't sail alone anymore.",
      },
      camera: {
        from: [5.0, 6.2, 10.0],
        to: [0, 7.0, 21.8],
        lookFrom: [0, 4.0, -4.0],
        lookTo: [0, 3.4, -8.5],
        anchor: 'chase_handover',
        fov: [48, 54],
      },
    },
  ],
  onEnd: [
    { type: 'mark_seen', data: { id: 'all_hands' } },
    { type: 'handover_sailing' },
  ],
};

export const FIRST_SHORE_CUTSCENE: Cutscene = {
  id: 'first_shore',
  title: 'The First Shore',
  once: false,
  shots: [
    {
      id: 'c12_s1_seven_ring',
      label: 'Seven Bells Together',
      duration: 5.5,
      overlay: 'ink',
      memoryStage: 'seven_towers',
      camera: {
        from: [0, 10, 22],
        to: [0, 8, 18],
        lookFrom: [0, 3, -10],
        lookTo: [0, 3, -14],
        anchor: 'ship',
        fov: [50, 48],
      },
      events: [
        { at: 0.2, type: 'sound', data: 'opening_bell' },
        { at: 2.0, type: 'sound', data: 'opening_bell_soft' },
        { at: 3.6, type: 'sound', data: 'opening_bell' },
      ],
    },
    {
      id: 'c12_s2_sea_folds',
      label: 'The Undertow Sleeps',
      duration: 6.0,
      overlay: 'titlecard',
      camera: {
        from: [0, 14, 24],
        to: [0, 11, 20],
        lookFrom: [0, 2, -14],
        lookTo: [0, 2, -16],
        anchor: 'ship',
        fov: [52, 50],
      },
      events: [
        { at: 0.0, type: 'time', data: 'morning' },
        { at: 0.0, type: 'weather', data: 'clear' },
        { at: 0.3, type: 'sound', data: 'opening_bell' },
      ],
    },
    {
      id: 'c12_s3_captain_last_line',
      label: "What's Behind That?",
      duration: 6.5,
      overlay: 'none',
      line: {
        who: 'captain',
        mood: 'joy',
        text: "Right. What's behind that?",
      },
      camera: {
        from: [4.2, 5.6, 8.2],
        to: [0, 7.0, 21.8],
        lookFrom: [0, 4.0, -4.0],
        lookTo: [0, 3.4, -8.5],
        anchor: 'chase_handover',
        fov: [48, 54],
      },
      events: [{ at: 0.4, type: 'sound', data: 'horn' }],
    },
  ],
  onEnd: [
    { type: 'mark_seen', data: { id: 'first_shore' } },
    { type: 'complete_story' },
    { type: 'handover_sailing' },
  ],
};
