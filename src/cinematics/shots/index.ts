import type { Cutscene } from '../engine/types';
import { OPENING_BELL_CUTSCENE } from './openingBell';
import {
  BRAN_JOINS_CUTSCENE,
  HOARFATHER_FREED_CUTSCENE,
  HOARFATHER_REVEAL_CUTSCENE,
} from './shiverglassCutscenes';

export const CUTSCENES: Record<string, Cutscene> = {
  [OPENING_BELL_CUTSCENE.id]: OPENING_BELL_CUTSCENE,
  [HOARFATHER_REVEAL_CUTSCENE.id]: HOARFATHER_REVEAL_CUTSCENE,
  [HOARFATHER_FREED_CUTSCENE.id]: HOARFATHER_FREED_CUTSCENE,
  [BRAN_JOINS_CUTSCENE.id]: BRAN_JOINS_CUTSCENE,
};

export function getCutsceneById(id: string): Cutscene | null {
  return CUTSCENES[id] ?? null;
}

export {
  OPENING_BELL_CUTSCENE,
  HOARFATHER_REVEAL_CUTSCENE,
  HOARFATHER_FREED_CUTSCENE,
  BRAN_JOINS_CUTSCENE,
};
