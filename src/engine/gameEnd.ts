import type { Chess } from 'chess.js';
import type { GameResult } from '../shared/types';
import { otherColor } from '../shared/types';
import type { GameState } from './state';
import { chessFor, legalMoves } from './rules';
import type { EngineMove } from './rules';

/**
 * Decide whether the game is over in the current position. Checkmate and
 * stalemate come from the engine's own legal-move list (which later accounts
 * for modifiers, the mech and the Golf Swing); repetition uses the engine's
 * own history. Draws are applied automatically, as on chess.com.
 */
export function evaluateEnd(
  s: GameState,
  chess: Chess = chessFor(s),
  moves: readonly EngineMove[] = legalMoves(s, chess),
): GameResult | null {
  if (moves.length === 0) {
    return chess.inCheck()
      ? { winner: otherColor(s.turn), reason: 'checkmate' }
      : { winner: null, reason: 'stalemate' };
  }
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' };
  const current = s.repetition[s.repetition.length - 1];
  if (current !== undefined && s.repetition.filter((k) => k === current).length >= 3) {
    return { winner: null, reason: 'repetition' };
  }
  if (s.halfmoveClock >= 100) return { winner: null, reason: 'fifty-move' };
  return null;
}
