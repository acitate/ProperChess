import { EVENT_NAMES } from '../../shared/events';
import type { Square } from '../../shared/types';
import { ALL_SQUARES, FILES, fileOf, rankOf } from '../../shared/types';
import { pieceAt, piecesOf } from '../state';
import type { GameState } from '../state';
import type { EventDef } from './types';

/** Squares a Black pawn on `sq` attacks (it moves toward rank 1). */
function blackPawnAttacks(sq: Square): Square[] {
  const f = FILES.indexOf(fileOf(sq));
  const r = rankOf(sq) - 1;
  if (r < 1) return [];
  return [FILES[f - 1], FILES[f + 1]].filter((x) => x !== undefined).map((x) => `${x}${r}` as Square);
}

/** Empty squares on ranks 2–3 where a Black pawn would not give check. */
function spySquares(s: GameState): Square[] {
  const king = piecesOf(s, 'w', 'k')[0];
  return ALL_SQUARES.filter(
    (sq) =>
      (rankOf(sq) === 2 || rankOf(sq) === 3) &&
      !pieceAt(s, sq) &&
      !(king && blackPawnAttacks(sq).includes(king.square)),
  );
}

export const spySoldier: EventDef = {
  id: 'spySoldier',
  steps: ['Pick the pawn to send', 'Pick where it joins White (rank 2 or 3)'],
  gate: () => true,
  inputs(s) {
    const targets = spySquares(s);
    return piecesOf(s, 'b', 'p')
      .filter((p) => !s.disguises[p.id])
      .flatMap((p) => targets.map((t) => [p.square, t]));
  },
  apply(s, [from, to]) {
    const pawn = pieceAt(s, from!)!;
    pawn.square = to!;
    s.disguises[pawn.id] = 'spy';
  },
  label: (_s, [, to]) => `${EVENT_NAMES.spySoldier} (${to})`,
  clips: () => ['spy_1', 'spy_2'],
  highlight: (_s, [, to]) => [to!],
  cutscene: (s, [from, to], _viewer, clips) => ({
    eventId: 'spySoldier',
    params: { from: from!, to: to!, pieceId: pieceAt(s, from!)!.id },
    clips,
  }),
};
