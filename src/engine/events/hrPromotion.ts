import { EVENT_NAMES } from '../../shared/events';
import { rankOf } from '../../shared/types';
import { pieceAt, piecesOf } from '../state';
import type { EventDef } from './types';

export const hrPromotion: EventDef = {
  id: 'hrPromotion',
  steps: ['Pick a pawn to promote'],
  gate: () => true,
  inputs: (s) =>
    piecesOf(s, 'b', 'p')
      .filter((p) => rankOf(p.square) === 2 || rankOf(p.square) === 3)
      .map((p) => [p.square]),
  apply(s, [sq]) {
    const pawn = pieceAt(s, sq!)!;
    pawn.type = 'q';
    delete s.disguises[pawn.id];
  },
  label: (_s, [sq]) => `${EVENT_NAMES.hrPromotion} (${sq})`,
  clips: () => ['hr_1', 'hr_2'],
  cutscene: (s, [sq], _viewer, clips) => ({
    eventId: 'hrPromotion',
    params: { square: sq!, pieceId: pieceAt(s, sq!)!.id },
    clips,
  }),
};
