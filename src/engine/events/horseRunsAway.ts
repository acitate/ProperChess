import { EVENT_NAMES } from '../../shared/events';
import { rankOf } from '../../shared/types';
import { pieceAt, piecesOf } from '../state';
import type { EventDef } from './types';

export const horseRunsAway: EventDef = {
  id: 'horseRunsAway',
  steps: ['Pick the White knight to scare'],
  gate: () => true,
  inputs: (s) =>
    piecesOf(s, 'w', 'n')
      .filter((n) => rankOf(n.square) >= 2 && rankOf(n.square) <= 7)
      .map((n) => [n.square]),
  apply(s, [sq]) {
    // The rider stays, on foot: a pawn with a sword.
    const knight = pieceAt(s, sq!)!;
    knight.type = 'p';
    s.swords = [...s.swords, knight.id];
  },
  label: (_s, [sq]) => `${EVENT_NAMES.horseRunsAway} (${sq})`,
  clips: () => ['horse_1', 'horse_2'],
  cutscene: (s, [sq], _viewer, clips) => ({
    eventId: 'horseRunsAway',
    params: { square: sq!, pieceId: pieceAt(s, sq!)!.id },
    clips,
  }),
};
