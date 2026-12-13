import { EVENT_NAMES } from '../../shared/events';
import type { Square } from '../../shared/types';
import { FILES, fileOf, rankOf } from '../../shared/types';
import { pieceAt, piecesOf, removePiece } from '../state';
import type { GameState } from '../state';
import type { EventDef } from './types';

export function squareColor(sq: Square): 'light' | 'dark' {
  return (FILES.indexOf(fileOf(sq)) + rankOf(sq)) % 2 === 1 ? 'dark' : 'light';
}

function bishops(s: GameState) {
  return piecesOf(s, 'b', 'b');
}

function bothColors(s: GameState): boolean {
  const colors = new Set(bishops(s).map((b) => squareColor(b.square)));
  return colors.size === 2;
}

export const bishopSchism: EventDef = {
  id: 'bishopSchism',
  steps: ['Pick the bishop who leaves'],
  gate: bothColors,
  inputs: (s) => (bothColors(s) ? bishops(s).map((b) => [b.square]) : []),
  apply(s, [sq]) {
    removePiece(s, pieceAt(s, sq!)!.id);
    s.sect = squareColor(sq!);
  },
  label: (_s, [sq]) => `${EVENT_NAMES.bishopSchism} (${sq})`,
  clips: () => ['schism_1', 'schism_2'],
  cutscene(s, [sq], _viewer, clips) {
    const leaving = pieceAt(s, sq!)!;
    const staying = bishops(s).find((b) => squareColor(b.square) !== squareColor(sq!))!;
    return {
      eventId: 'bishopSchism',
      params: { leaving: sq!, leavingId: leaving.id, staying: staying.square, stayingId: staying.id },
      clips,
    };
  },
};
