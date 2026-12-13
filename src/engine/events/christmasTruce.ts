import { EVENT_NAMES } from '../../shared/events';
import type { Square } from '../../shared/types';
import { FILES, rankOf } from '../../shared/types';
import { addModifier } from '../modifiers';
import { pieceAt, piecesOf } from '../state';
import type { GameState } from '../state';
import type { EventDef } from './types';

/**
 * Head-to-head pawn pairs: a White pawn and a Black pawn on the same file,
 * the Black one directly in front of the White one. Closest to the d and e
 * files first.
 */
export function headToHeadPairs(s: GameState): { white: Square; black: Square }[] {
  const pairs: { white: Square; black: Square }[] = [];
  for (const p of piecesOf(s, 'w', 'p')) {
    const ahead = `${p.square[0]}${rankOf(p.square) + 1}` as Square;
    const other = rankOf(p.square) < 8 ? pieceAt(s, ahead) : undefined;
    if (other?.type === 'p' && other.color === 'b') pairs.push({ white: p.square, black: ahead });
  }
  const fromCenter = (sq: Square) => Math.abs(FILES.indexOf(sq[0] as (typeof FILES)[number]) - 3.5);
  return pairs.sort((a, b) => fromCenter(a.white) - fromCenter(b.white) || a.white.localeCompare(b.white));
}

export const christmasTruce: EventDef = {
  id: 'christmasTruce',
  steps: [],
  gate: (s) => s.fullmoveNumber >= 8 && headToHeadPairs(s).length > 0,
  inputs: () => [[]],
  apply(s) {
    addModifier(s, 'truce');
  },
  label: () => EVENT_NAMES.christmasTruce,
  clips: () => ['truce_1', 'truce_2'],
  highlight: () => [],
  cutscene(s, _input, _viewer, clips) {
    const pair = headToHeadPairs(s)[0]!;
    return {
      eventId: 'christmasTruce',
      params: {
        white: pair.white,
        black: pair.black,
        whiteId: pieceAt(s, pair.white)!.id,
        blackId: pieceAt(s, pair.black)!.id,
      },
      clips,
    };
  },
};
