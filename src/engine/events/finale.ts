import type { ClipId } from '../../shared/clips';
import type { CutsceneDescriptor } from '../../shared/events';
import type { Color } from '../../shared/types';
import { switchTo } from '../clocks';
import { entry } from '../notation';
import { cloneState, piecesOf } from '../state';
import type { GameState } from '../state';
import { distinctEventsUsed } from './index';

export const FINALE_CLIPS: ClipId[] = ['finale_1', 'finale_2', 'finale_3', 'finale_4'];

/**
 * The finale is open on Black's turn once enough distinct event types have
 * been used (the threshold is set in the lobby; 0 opens it at once).
 */
export function finaleAvailable(s: GameState): boolean {
  return !s.result && s.turn === 'b' && distinctEventsUsed(s) >= s.settings.finaleThreshold;
}

export interface FinaleOutcome {
  state: GameState;
  clips: ClipId[];
  cutscene: (viewer: Color) => CutsceneDescriptor;
}

/** Urination: the game ends, Black wins. */
export function applyFinale(s: GameState, now: number): FinaleOutcome | null {
  if (!finaleAvailable(s)) return null;
  const next = cloneState(s);
  next.result = { winner: 'b', reason: 'urination' };
  next.lastAction = [];
  next.moveList = [...s.moveList, entry(s.fullmoveNumber, 'b', 'Urination')];
  next.clocks = switchTo(next.clocks, null, now);
  const king = piecesOf(s, 'w', 'k')[0];
  const descriptor: CutsceneDescriptor = {
    eventId: 'finale',
    params: { kingId: king?.id ?? null },
    clips: FINALE_CLIPS,
  };
  return { state: next, clips: FINALE_CLIPS, cutscene: () => descriptor };
}
