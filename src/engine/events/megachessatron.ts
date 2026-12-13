import { EVENT_NAMES } from '../../shared/events';
import type { Square } from '../../shared/types';
import { pieceAt, piecesOf, removePiece } from '../state';
import type { GameState } from '../state';
import type { EventDef } from './types';

/** Pawns that can join the mech: Black's undisguised pawns (a disguise would give itself away). */
function parts(s: GameState): Square[] {
  return piecesOf(s, 'b', 'p')
    .filter((p) => !s.disguises[p.id])
    .map((p) => p.square)
    .sort();
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  items.forEach((item, i) => {
    for (const rest of combinations(items.slice(i + 1), k - 1)) out.push([item, ...rest]);
  });
  return out;
}

export const megachessatron: EventDef = {
  id: 'megachessatron',
  steps: ['Pick the anchor pawn (the mech stands here)', 'Pick 3 more pawns', 'Pick 2 more pawns', 'Pick 1 more pawn'],
  unorderedFrom: 1,
  gate: (s) => parts(s).length >= 4,
  inputs(s) {
    const pawns = parts(s);
    return pawns.flatMap((anchor) =>
      combinations(
        pawns.filter((p) => p !== anchor),
        3,
      ).map((others) => [anchor, ...others]),
    );
  },
  apply(s, [anchor, ...others]) {
    for (const sq of others) removePiece(s, pieceAt(s, sq)!.id);
    const mech = pieceAt(s, anchor!)!;
    mech.type = 'q';
    s.mech = mech.id;
  },
  label: (_s, [anchor]) => `${EVENT_NAMES.megachessatron} (${anchor})`,
  clips: (s) =>
    piecesOf(s, 'w', 'q').length > 0
      ? ['mech_1', 'mech_2', 'mech_3', 'mech_queen_hint']
      : ['mech_1', 'mech_2', 'mech_3'],
  highlight: (_s, [anchor]) => [anchor!],
  cutscene: (s, [anchor, ...others], _viewer, clips) => ({
    eventId: 'megachessatron',
    params: {
      anchor: anchor!,
      anchorId: pieceAt(s, anchor!)!.id,
      parts: others.map((sq) => ({ square: sq, pieceId: pieceAt(s, sq)!.id })),
    },
    clips,
  }),
};
