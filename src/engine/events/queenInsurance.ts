import { EVENT_NAMES } from '../../shared/events';
import { addPiece, pieceAt } from '../state';
import type { EventDef } from './types';

export const queenInsurance: EventDef = {
  id: 'queenInsurance',
  steps: [],
  // Only Black's starting queen is insured, and only once it has been captured.
  gate: (s) => s.originalQueenCaptured,
  inputs: (s) => (pieceAt(s, 'd8') ? [] : [[]]),
  apply(s) {
    addPiece(s, 'q', 'b', 'd8');
  },
  label: () => EVENT_NAMES.queenInsurance,
  clips: () => ['insurance_1', 'insurance_2'],
  highlight: () => ['d8'],
  cutscene: (_s, _input, _viewer, clips) => ({
    eventId: 'queenInsurance',
    params: { square: 'd8' },
    clips,
  }),
};
