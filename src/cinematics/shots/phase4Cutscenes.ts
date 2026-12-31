/**
 * Phase 4 Crew Cutscenes (docs/GAME_BIBLE.md Section 8):
 * - Cutscene 5: "Four Hundred and Thirteen" (Ilse Quill joins as navigator)
 * - Cutscene 6: "And That's Why I'm Banned There" (Mother Pym joins as cook)
 */

import type { Cutscene } from '../engine/types';

export const ILSE_JOINS_CUTSCENE: Cutscene = {
  id: 'ilse_joins',
  title: 'Four Hundred and Thirteen',
  once: true,
  shots: [
    {
      id: 'c5_s1_boots',
      label: 'First Island',
      duration: 4.5,
      overlay: 'none',
      camera: {
        from: [6.0, 5.8, 12.0],
        to: [3.8, 5.4, 9.0],
        lookFrom: [0, 4.0, -3.5],
        lookTo: [0, 4.0, -5.0],
        anchor: 'ship',
        fov: [48, 44],
      },
      events: [{ at: 0.0, type: 'silence', data: true }],
    },
    {
      id: 'c5_s2_ilse_line',
      label: 'Charted Four Hundred and Twelve',
      duration: 5.0,
      overlay: 'none',
      line: {
        who: 'ilse',
        mood: 'joy',
        text: 'Four hundred and twelve islands on paper. This one finally has sand.',
      },
      camera: {
        from: [-4.2, 5.4, 7.2],
        to: [-3.6, 5.1, 5.8],
        lookFrom: [0, 4.2, -3.0],
        lookTo: [0, 4.2, -4.0],
        anchor: 'ship',
        fov: [46, 44],
      },
      events: [{ at: 0.0, type: 'silence', data: false }],
    },
    {
      id: 'c5_s3_ilse_smug',
      label: 'Hold the Map Right',
      duration: 4.8,
      overlay: 'none',
      line: {
        who: 'ilse',
        mood: 'smug',
        text: 'Take me along, Captain. Someone should hold your charts right side up.',
      },
      camera: {
        from: [-3.0, 5.2, 6.0],
        to: [0, 7.0, 21.8],
        lookFrom: [0, 4.0, -4.0],
        lookTo: [0, 3.4, -8.5],
        anchor: 'chase_handover',
        fov: [46, 54],
      },
    },
  ],
  onEnd: [
    { type: 'mark_seen', data: { id: 'ilse_joins' } },
    { type: 'recruit_ilse' },
    { type: 'handover_sailing' },
  ],
};

export const PYM_JOINS_CUTSCENE: Cutscene = {
  id: 'pym_joins',
  title: "And That's Why I'm Banned There",
  once: true,
  shots: [
    {
      id: 'c6_s1_smug_entrance',
      label: 'Soup Pot Escape',
      duration: 4.2,
      overlay: 'speedlines',
      camera: {
        from: [-7.5, 5.0, 14.0],
        to: [4.5, 5.2, 10.0],
        lookFrom: [0, 4.2, -3.5],
        lookTo: [0, 4.2, -4.0],
        anchor: 'ship',
        fov: [56, 50],
        ease: 'outExpo',
      },
      events: [{ at: 0.1, type: 'sound', data: 'horn' }],
    },
    {
      id: 'c6_s2_pym_line',
      label: 'Volcano Kitchen',
      duration: 5.5,
      overlay: 'none',
      line: {
        who: 'pym',
        mood: 'smug',
        text: "Turns out a volcano belongs to the whole town. And that's why I'm banned there.",
      },
      camera: {
        from: [3.8, 5.6, 7.0],
        to: [3.2, 5.4, 5.8],
        lookFrom: [0, 4.0, -3.5],
        lookTo: [0, 4.0, -4.5],
        anchor: 'ship',
        fov: [46, 44],
      },
    },
    {
      id: 'c6_s3_pym_join',
      label: 'Stove Is Open',
      duration: 4.5,
      overlay: 'none',
      line: {
        who: 'pym',
        mood: 'joy',
        text: "Move your boots, Captain. Tonight we're cooking Storm Chowder.",
      },
      camera: {
        from: [2.8, 5.2, 5.4],
        to: [0, 7.0, 21.8],
        lookFrom: [0, 4.0, -4.0],
        lookTo: [0, 3.4, -8.5],
        anchor: 'chase_handover',
        fov: [46, 54],
      },
    },
  ],
  onEnd: [
    { type: 'mark_seen', data: { id: 'pym_joins' } },
    { type: 'recruit_pym' },
    { type: 'handover_sailing' },
  ],
};
