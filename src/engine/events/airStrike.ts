import { EVENT_NAMES } from '../../shared/events';
import { pieceAt, piecesOf, removePiece } from '../state';
import type { EventDef } from './types';

export const airStrike: EventDef = {
  id: 'airStrike',
  steps: ['Pick a White piece to bomb'],
  gate: (s) => s.fullmoveNumber >= 10,
  inputs: (s) =>
    piecesOf(s, 'w')
      .filter((p) => p.type !== 'k')
      .map((p) => [p.square]),
  apply(s, [sq]) {
    removePiece(s, pieceAt(s, sq!)!.id);
    if (!s.craters.includes(sq!)) s.craters = [...s.craters, sq!];
  },
  label: (_s, [sq]) => `${EVENT_NAMES.airStrike} (${sq})`,
  clips: () => ['air_1', 'air_2', 'air_3'],
  cutscene: (s, [sq], _viewer, clips) => ({
    eventId: 'airStrike',
    params: { square: sq!, pieceId: pieceAt(s, sq!)!.id },
    clips,
  }),
};
