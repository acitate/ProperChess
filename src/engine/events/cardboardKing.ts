import { EVENT_NAMES } from '../../shared/events';
import { pieceAt, piecesOf } from '../state';
import type { EventDef } from './types';

export const cardboardKing: EventDef = {
  id: 'cardboardKing',
  steps: ['Pick the pawn to hide behind a cutout king'],
  gate: () => true,
  inputs: (s) =>
    piecesOf(s, 'b', 'p')
      .filter((p) => !s.disguises[p.id])
      .map((p) => [p.square]),
  apply(s, [sq]) {
    s.disguises[pieceAt(s, sq!)!.id] = 'cardboard';
  },
  label: (_s, [sq]) => `${EVENT_NAMES.cardboardKing} (${sq})`,
  clips: () => ['cardboard_1'],
  cutscene: (s, [sq], _viewer, clips) => ({
    eventId: 'cardboardKing',
    params: { square: sq!, pieceId: pieceAt(s, sq!)!.id },
    clips,
  }),
};
