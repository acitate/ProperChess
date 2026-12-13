import { EVENT_NAMES } from '../../shared/events';
import type { Square } from '../../shared/types';
import { fileOf, FILES, rankOf } from '../../shared/types';
import { addModifier } from '../modifiers';
import { chessMoves } from '../rules';
import { pieceAt, piecesOf } from '../state';
import type { GameState } from '../state';
import type { EventDef } from './types';

/** The White pawn nearest White's king, which holds the "abolish the monarchy" sign. */
export function monarchistPawn(s: GameState): Square | null {
  const king = piecesOf(s, 'w', 'k')[0];
  const pawns = piecesOf(s, 'w', 'p').map((p) => p.square);
  if (!king || pawns.length === 0) return null;
  const col = (sq: Square) => FILES.indexOf(fileOf(sq));
  const dist = (sq: Square) =>
    Math.max(Math.abs(col(sq) - col(king.square)), Math.abs(rankOf(sq) - rankOf(king.square)));
  return pawns.sort((a, b) => dist(a) - dist(b) || a.localeCompare(b))[0]!;
}

export const pawnStrike: EventDef = {
  id: 'pawnStrike',
  steps: [],
  gate: (s) => piecesOf(s, 'w', 'p').length >= 3,
  // White must keep a legal move that is not a pawn move.
  allowedAfter: (after) => chessMoves(after).some((m) => pieceAt(after, m.from)?.type !== 'p'),
  inputs: () => [[]],
  apply(s) {
    addModifier(s, 'strike');
  },
  label: () => EVENT_NAMES.pawnStrike,
  clips: () => ['strike_1', 'strike_2', 'strike_3'],
  highlight: () => [],
  cutscene: (s, _input, _viewer, clips) => ({
    eventId: 'pawnStrike',
    params: { pawns: piecesOf(s, 'w', 'p').map((p) => p.square), monarchist: monarchistPawn(s) },
    clips,
  }),
};
