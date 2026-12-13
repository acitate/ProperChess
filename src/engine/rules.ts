import { Chess } from 'chess.js';
import type { Square as ChessSquare } from 'chess.js';
import type { PieceId, PromotionType, Square } from '../shared/types';
import { toFen, placementOf, castlingOf } from './fen';
import { cloneState, pieceAt, piecesOf, removePiece } from './state';
import type { GameState } from './state';
import { canAct, restrictMoves } from './modifiers';
import type { GolfSwing, MoveSet } from './modifiers';
import { stripSuffix } from './notation';

/** A legal normal move, as the engine sees it. */
export interface EngineMove {
  from: Square;
  to: Square;
  promotion?: PromotionType;
  pieceId: PieceId;
  /** Square of the captured piece (differs from `to` for en passant). */
  captureSquare?: Square;
  capturedId?: PieceId;
  /** chess.js flags: n normal, b double pawn push, e en passant, c capture, p promotion, k/q castling. */
  flags: string;
  /** SAN without check suffix. */
  san: string;
  /** chess.js says the move gives check (it does not know the mech rules). */
  givesCheck: boolean;
}

export interface MoveRequest {
  from: Square;
  to: Square;
  promotion?: PromotionType;
}

/**
 * chess.js instance for the state's derived FEN. chess.js validates the FEN;
 * a throw here means the engine produced a position it should never reach.
 */
export function chessFor(s: GameState): Chess {
  return new Chess(toFen(s));
}

/** Legal normal moves for the side to move, with the active modifiers applied. */
export function legalMoves(s: GameState, chess: Chess = chessFor(s)): EngineMove[] {
  return moveSet(s, chess).legal;
}

/**
 * Everything the side to move may do: chess.js's moves, minus captures of
 * the mech (White can never take it) and minus Black moves that would mate
 * with the mech among the checkers while White has a queen; then the
 * modifiers; plus the Golf Swing.
 */
export function moveSet(s: GameState, chess: Chess = chessFor(s)): MoveSet {
  if (s.result) return { legal: [], refused: [], reactions: [], golf: null };
  let all = chessMoves(s, chess);
  if (s.mech) {
    if (s.turn === 'w') all = all.filter((m) => m.capturedId !== s.mech);
    else if (piecesOf(s, 'w', 'q').length > 0) all = all.filter((m) => !(m.givesCheck && matesWithMech(s, m)));
  }
  return restrictMoves(s, all, golfSwing(s));
}

/** The Golf Swing for White right now, or null: needs the mech, a White queen, and a safe king afterwards. */
export function golfSwing(s: GameState): GolfSwing | null {
  if (s.turn !== 'w' || !s.mech || s.result) return null;
  const mech = s.pieces[s.mech];
  const queens = piecesOf(s, 'w', 'q').map((q) => q.square);
  const king = piecesOf(s, 'w', 'k')[0];
  if (!mech || queens.length === 0 || !king) return null;
  const without = cloneState(s);
  removePiece(without, mech.id);
  if (isAttacked(without, king.square, 'b')) return null;
  return { mech: mech.square, queens };
}

/** Would this Black move checkmate White with the mech among the pieces giving check? */
function matesWithMech(s: GameState, m: EngineMove): boolean {
  const after = simulate(s, m);
  const king = piecesOf(after, 'w', 'k')[0];
  const mech = after.mech ? after.pieces[after.mech] : undefined;
  if (!king || !mech) return false;
  const chess = chessFor(after);
  if (!chess.attackers(king.square as ChessSquare, 'b').includes(mech.square as ChessSquare)) return false;
  return !canAct(moveSet(after, chess));
}

/** The position after a move, with only what move generation needs (no clocks, notation or narration). */
export function simulate(s: GameState, m: EngineMove): GameState {
  const next = cloneState(s);
  if (m.capturedId) removePiece(next, m.capturedId);
  const mover = next.pieces[m.pieceId]!;
  mover.square = m.to;
  if (m.promotion) mover.type = m.promotion;
  if (m.flags.includes('k') || m.flags.includes('q')) {
    const rank = m.from[1];
    const [from, to] = m.flags.includes('k') ? [`h${rank}`, `f${rank}`] : [`a${rank}`, `d${rank}`];
    pieceAt(next, from as Square)!.square = to as Square;
  }
  next.epSquare = m.flags.includes('b') ? (`${m.from[0]}${(Number(m.from[1]) + Number(m.to[1])) / 2}` as Square) : null;
  next.turn = s.turn === 'w' ? 'b' : 'w';
  return next;
}

/** Every move chess.js allows, before any modifier. */
export function chessMoves(s: GameState, chess: Chess = chessFor(s)): EngineMove[] {
  return chess.moves({ verbose: true }).map((m) => {
    const from = m.from as Square;
    const to = m.to as Square;
    const mover = pieceAt(s, from);
    if (!mover) throw new Error(`No piece on ${from} for move ${m.san}`);
    const move: EngineMove = {
      from,
      to,
      pieceId: mover.id,
      flags: m.flags,
      san: stripSuffix(m.san),
      givesCheck: /[+#]$/.test(m.san),
    };
    if (m.promotion) move.promotion = m.promotion as PromotionType;
    if (m.flags.includes('e')) {
      move.captureSquare = `${to[0]}${from[1]}` as Square;
    } else if (m.flags.includes('c')) {
      move.captureSquare = to;
    }
    if (move.captureSquare) {
      const captured = pieceAt(s, move.captureSquare);
      if (!captured) throw new Error(`No piece to capture on ${move.captureSquare}`);
      move.capturedId = captured.id;
    }
    return move;
  });
}

export function findMove(moves: readonly EngineMove[], req: MoveRequest): EngineMove | undefined {
  return moves.find(
    (m) => m.from === req.from && m.to === req.to && (m.promotion ?? null) === (req.promotion ?? null),
  );
}

export function inCheck(s: GameState, chess: Chess = chessFor(s)): boolean {
  return chess.inCheck();
}

/** Is `sq` attacked by `by`? */
export function isAttacked(s: GameState, sq: Square, by: 'w' | 'b', chess: Chess = chessFor(s)): boolean {
  return chess.isAttacked(sq as ChessSquare, by);
}

/**
 * Position identity for threefold repetition: placement, side to move,
 * castling rights, and the en passant square only when an en passant capture
 * is actually possible.
 */
export function positionKey(s: GameState, moves: readonly EngineMove[] = legalMoves(s)): string {
  const ep = s.epSquare && moves.some((m) => m.flags.includes('e')) ? s.epSquare : '-';
  return `${placementOf(s)} ${s.turn} ${castlingOf(s)} ${ep}`;
}
