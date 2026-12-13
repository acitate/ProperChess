import { Chess } from 'chess.js';
import type { Square as ChessSquare } from 'chess.js';
import type { PieceId, PromotionType, Square } from '../shared/types';
import { toFen, placementOf, castlingOf } from './fen';
import { pieceAt } from './state';
import type { GameState } from './state';
import { restrictMoves } from './modifiers';
import type { MoveSet } from './modifiers';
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

/** Legal moves plus what the modifiers refuse or react to (see modifiers.ts). */
export function moveSet(s: GameState, chess: Chess = chessFor(s)): MoveSet {
  if (s.result) return { legal: [], refused: [], reactions: [] };
  return restrictMoves(s, chessMoves(s, chess));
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
