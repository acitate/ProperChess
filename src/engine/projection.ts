import type { Color, PieceType } from '../shared/types';
import type { PlayerInfo, PlayerView, ViewMove, ViewPiece } from '../shared/view';
import { remainingAt } from './clocks';
import { chessFor, legalMoves } from './rules';
import { piecesOf } from './state';
import type { GameState } from './state';

const START_COUNT: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const ORDER: PieceType[] = ['p', 'n', 'b', 'r', 'q'];

/**
 * Build the view one player is allowed to see. Every field is copied
 * explicitly, so nothing from the full state reaches a player by accident.
 */
export function projectView(
  s: GameState,
  viewer: Color,
  now: number,
  players: Record<Color, PlayerInfo>,
): PlayerView {
  const chess = chessFor(s);
  const pieces: ViewPiece[] = Object.values(s.pieces).map((p) => ({
    id: p.id,
    type: p.type,
    color: p.color,
    square: p.square,
    inverted: s.inverted.includes(p.id),
  }));

  let legal: ViewMove[] = [];
  if (!s.result && s.turn === viewer) {
    legal = legalMoves(s, chess).map((m) =>
      m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to },
    );
  }

  const king = piecesOf(s, s.turn, 'k')[0];
  const check = king && chess.inCheck() ? king.square : null;

  return {
    you: viewer,
    turn: s.turn,
    pieces,
    legalMoves: legal,
    lastAction: [...s.lastAction],
    check,
    moveList: s.moveList.map((e) => ({ moveNumber: e.moveNumber, color: e.color, text: e.text })),
    clocks: {
      remaining: { w: remainingAt(s.clocks, 'w', now), b: remainingAt(s.clocks, 'b', now) },
      running: s.clocks.running,
    },
    missing: { w: missingPieces(s, 'w'), b: missingPieces(s, 'b') },
    players: {
      w: { label: players.w.label, rating: players.w.rating },
      b: { label: players.b.label, rating: players.b.rating },
    },
    result: s.result ? { winner: s.result.winner, reason: s.result.reason } : null,
    craters: [...s.craters],
  };
}

/** Pieces of `color` no longer on the board, compared with a full starting set. */
export function missingPieces(s: GameState, color: Color): PieceType[] {
  const count: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const p of piecesOf(s, color)) count[p.type] += 1;
  // A promoted piece came from a pawn, so it doesn't make a pawn "missing".
  let promoted = 0;
  for (const t of ['n', 'b', 'r', 'q'] as const) promoted += Math.max(0, count[t] - START_COUNT[t]);
  const out: PieceType[] = [];
  for (const t of ORDER) {
    const gone = t === 'p' ? START_COUNT.p - count.p - promoted : START_COUNT[t] - count[t];
    for (let i = 0; i < gone; i++) out.push(t);
  }
  return out;
}
