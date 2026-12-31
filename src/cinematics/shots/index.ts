import type { Cutscene } from '../engine/types';
import { OPENING_BELL_CUTSCENE } from './openingBell';

export const CUTSCENES: Record<string, Cutscene> = {
  [OPENING_BELL_CUTSCENE.id]: OPENING_BELL_CUTSCENE,
};

export function getCutsceneById(id: string): Cutscene | null {
  return CUTSCENES[id] ?? null;
}

export { OPENING_BELL_CUTSCENE };
