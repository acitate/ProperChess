import type { ClipId } from '../shared/clips';
import type { EngineMove } from './rules';
import type { GameState } from './state';

/**
 * Narration for a normal move. `before` is the state the move was made in;
 * `after` is the new state, whose once-per-game bookkeeping is updated here.
 * Most moves are silent.
 */
export function narrateMove(
  before: GameState,
  after: GameState,
  move: EngineMove,
  gaveCheck: boolean,
): ClipId[] {
  const color = before.turn;
  const clips: ClipId[] = [];
  const played = after.playedClips;
  const once = (id: ClipId): boolean => {
    if (played.clips.includes(id)) return false;
    played.clips = [...played.clips, id];
    return true;
  };

  if (color === 'w' && before.fullmoveNumber === 1 && !before.moveList.some((e) => e.color === 'w')) {
    clips.push(move.san === 'e4' ? 'start' : 'start_alt');
  }

  if ((move.flags.includes('k') || move.flags.includes('q')) && !played.castled.includes(color)) {
    played.castled = [...played.castled, color];
    clips.push('castle');
  }

  if (move.capturedId) {
    if (once('first_capture')) clips.push('first_capture');
    const captured = before.pieces[move.capturedId];
    if (captured?.type === 'q' && before.mech !== move.pieceId) clips.push('queen_lost');
  }

  const mate = after.result?.reason === 'checkmate';
  if (mate) {
    clips.push(color === 'b' ? 'mate_troller' : 'mate_victim');
  } else if (gaveCheck && once('first_check')) {
    // Checkmate has its own line, so the first-check line is kept for a real check.
    clips.push('first_check');
  }
  return clips;
}
