import { EVENT_NAMES } from '../../shared/events';
import type { Square } from '../../shared/types';
import { FILES, fileOf, rankOf } from '../../shared/types';
import { pieceAt, piecesOf } from '../state';
import type { GameState } from '../state';
import type { EventDef } from './types';

/** [bishop, pawn] pairs: a Black bishop with a clear diagonal to a White pawn. */
function conversions(s: GameState): Square[][] {
  const out: Square[][] = [];
  for (const b of piecesOf(s, 'b', 'b')) {
    const f0 = FILES.indexOf(fileOf(b.square));
    const r0 = rankOf(b.square);
    for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      for (let k = 1; k < 8; k++) {
        const file = FILES[f0 + df * k];
        const rank = r0 + dr * k;
        if (!file || rank < 1 || rank > 8) break;
        const sq = `${file}${rank}` as Square;
        const p = pieceAt(s, sq);
        if (!p) continue;
        if (p.color === 'w' && p.type === 'p') out.push([b.square, sq]);
        break;
      }
    }
  }
  return out;
}

export const wololo: EventDef = {
  id: 'wololo',
  steps: ['Pick the preaching bishop', 'Pick the White pawn it converts'],
  gate: () => true,
  inputs: conversions,
  apply(s, [, pawnSq]) {
    // Same piece, new allegiance: it now moves toward rank 1.
    pieceAt(s, pawnSq!)!.color = 'b';
  },
  label: (_s, [, pawn]) => `${EVENT_NAMES.wololo} (${pawn})`,
  clips: () => ['wololo_chant', 'wololo_1', 'wololo_2'],
  highlight: (_s, [bishop, pawn]) => [bishop!, pawn!],
  cutscene: (s, [bishop, pawn], _viewer, clips) => ({
    eventId: 'wololo',
    params: {
      bishop: bishop!,
      bishopId: pieceAt(s, bishop!)!.id,
      pawn: pawn!,
      pawnId: pieceAt(s, pawn!)!.id,
    },
    clips,
  }),
};
