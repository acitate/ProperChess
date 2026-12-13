import { EVENT_NAMES } from '../../shared/events';
import { piecesOf, pieceAt } from '../state';
import type { EventDef } from './types';

export const rookInversion: EventDef = {
  id: 'rookInversion',
  steps: ['Pick a rook to invert'],
  repeatable: true,
  gate: () => true,
  inputs: (s) =>
    piecesOf(s, 'b', 'r')
      .filter((r) => !s.inverted.includes(r.id))
      .map((r) => [r.square]),
  apply(s, [sq]) {
    const rook = pieceAt(s, sq!)!;
    s.inverted = [...s.inverted, rook.id];
  },
  label: (_s, [sq]) => `${EVENT_NAMES.rookInversion} (${sq})`,
  // The full commentary plays on the first inversion only.
  clips: (s) => ((s.usedEvents.rookInversion ?? 0) === 0 ? ['rook_1', 'rook_2', 'rook_3'] : ['rook_1']),
  cutscene: (s, [sq], _viewer, clips) => ({
    eventId: 'rookInversion',
    params: { square: sq!, pieceId: pieceAt(s, sq!)!.id },
    clips,
  }),
};
