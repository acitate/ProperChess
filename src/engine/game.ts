import type { ClipId } from '../shared/clips';
import type { CutsceneDescriptor } from '../shared/events';
import type { Color, Square } from '../shared/types';
import { otherColor } from '../shared/types';
import { switchTo } from './clocks';
import { evaluateEnd } from './gameEnd';
import { countVictimTurn, hasModifier } from './modifiers';
import { narrateMove } from './narration';
import { entry, withSuffix } from './notation';
import { chessFor, findMove, legalMoves, moveSet, positionKey } from './rules';
import type { EngineMove, MoveRequest } from './rules';
import { cloneState, pieceAt, removePiece } from './state';
import type { GameState } from './state';

export interface MoveOutcome {
  state: GameState;
  move: EngineMove;
  /** Narration clips the move triggers, in order. */
  clips: ClipId[];
  /** A moment of the move to animate (the spy unmasking, the cardboard king falling), with the clips. */
  cutscene?: (viewer: Color) => CutsceneDescriptor;
}

/** Start the game: White's clock runs and the start position is recorded for repetition. */
export function startGame(s: GameState, now: number): GameState {
  const next = cloneState(s);
  next.repetition = [positionKey(next)];
  next.clocks = switchTo(next.clocks, next.result ? null : next.turn, now);
  return next;
}

/** Apply a normal move. Returns null if it is not legal for the side to move. */
export function applyMove(s: GameState, req: MoveRequest, now: number): MoveOutcome | null {
  if (s.result) return null;
  const move = findMove(legalMoves(s), req);
  if (!move) return null;

  const next = cloneState(s);
  const mover = next.pieces[move.pieceId]!;
  const color = mover.color;

  const disguise = s.disguises[move.pieceId];
  const capturedDisguise = move.capturedId ? s.disguises[move.capturedId] : undefined;
  if (move.capturedId) removePiece(next, move.capturedId);
  mover.square = move.to;
  // The spy unmasks the first time the troller moves it.
  if (disguise === 'spy') delete next.disguises[mover.id];
  if (move.promotion) {
    mover.type = move.promotion;
    delete next.disguises[mover.id];
    next.swords = next.swords.filter((id) => id !== mover.id);
  }

  if (move.flags.includes('k') || move.flags.includes('q')) {
    const rank = move.from[1];
    const [rookFrom, rookTo] = move.flags.includes('k')
      ? ([`h${rank}`, `f${rank}`] as Square[])
      : ([`a${rank}`, `d${rank}`] as Square[]);
    const rook = pieceAt(next, rookFrom!);
    if (!rook) throw new Error(`Castling without a rook on ${rookFrom}`);
    rook.square = rookTo!;
  }

  // A move from or to a king or rook home square ends that castling right for good.
  for (const sq of [move.from, move.to]) dropCastlingRightsTouching(next, sq);
  dropUnsupportedCastlingRights(next);

  next.epSquare = move.flags.includes('b')
    ? (`${move.from[0]}${(Number(move.from[1]) + Number(move.to[1])) / 2}` as Square)
    : null;
  next.halfmoveClock = mover.type === 'p' || move.capturedId || move.promotion ? 0 : s.halfmoveClock + 1;
  if (color === 'b') next.fullmoveNumber += 1;
  next.turn = otherColor(color);
  next.lastAction = [move.from, move.to];

  // Lines tied to events win over the normal-move lines of the same turn.
  const eventClips: ClipId[] = [];
  let moment: CutsceneDescriptor | null = null;
  if (disguise === 'spy') {
    eventClips.push('spy_reveal');
    moment = { eventId: 'spyReveal', params: { square: move.from, pieceId: move.pieceId }, clips: [] };
  }
  if (capturedDisguise === 'cardboard' && color === 'w') {
    eventClips.push('cardboard_hit');
    moment = {
      eventId: 'cardboardHit',
      params: { square: move.captureSquare!, pieceId: move.capturedId! },
      clips: [],
    };
  }
  if (color === 'w') eventClips.push(...countVictimTurn(next));
  if (
    color === 'b' &&
    move.capturedId &&
    hasModifier(s, 'truce') &&
    !next.playedClips.clips.includes('truce_betrayal')
  ) {
    next.playedClips = { ...next.playedClips, clips: [...next.playedClips.clips, 'truce_betrayal'] };
    eventClips.push('truce_betrayal');
  }

  const chess = chessFor(next);
  const nextSet = moveSet(next, chess);
  next.repetition = [...s.repetition, positionKey(next, nextSet.legal)];
  next.result = evaluateEnd(next, chess, nextSet);

  const check = chess.inCheck();
  const mate = next.result?.reason === 'checkmate';
  next.moveList = [...s.moveList, entry(s.fullmoveNumber, color, withSuffix(move.san, check, mate))];
  next.clocks = switchTo(next.clocks, next.result ? null : next.turn, now);
  // Called even when its lines are dropped, so once-per-game lines are used up.
  const moveClips = narrateMove(s, next, move, check);
  const clips = eventClips.length > 0 ? eventClips : moveClips;

  if (moment) {
    const descriptor = { ...moment, clips } as CutsceneDescriptor;
    return { state: next, move, clips, cutscene: () => descriptor };
  }
  return { state: next, move, clips };
}

export function resign(s: GameState, color: Color, now: number): GameState | null {
  if (s.result) return null;
  const next = cloneState(s);
  next.result = { winner: otherColor(color), reason: 'resignation' };
  next.clocks = switchTo(next.clocks, null, now);
  return next;
}

const HOME: Record<Color, { king: Square; k: Square; q: Square }> = {
  w: { king: 'e1', k: 'h1', q: 'a1' },
  b: { king: 'e8', k: 'h8', q: 'a8' },
};

function dropCastlingRightsTouching(s: GameState, sq: Square): void {
  for (const c of ['w', 'b'] as const) {
    const h = HOME[c];
    if (sq === h.king) s.castling[c] = { k: false, q: false };
    if (sq === h.k) s.castling[c].k = false;
    if (sq === h.q) s.castling[c].q = false;
  }
}

/**
 * Drop any castling right whose king or rook is no longer on its starting
 * square. Needed after events, which can remove or replace pieces.
 */
export function dropUnsupportedCastlingRights(s: GameState): void {
  for (const c of ['w', 'b'] as const) {
    const h = HOME[c];
    const king = pieceAt(s, h.king);
    if (!king || king.type !== 'k' || king.color !== c) {
      s.castling[c] = { k: false, q: false };
      continue;
    }
    for (const side of ['k', 'q'] as const) {
      const rook = pieceAt(s, h[side]);
      if (!rook || rook.type !== 'r' || rook.color !== c) s.castling[c][side] = false;
    }
  }
}

export interface GolfOutcome {
  state: GameState;
  clips: ClipId[];
  cutscene: (viewer: Color) => CutsceneDescriptor;
}

/**
 * The victim's Golf Swing: White's queen sends the mech off the board. It
 * uses White's turn, is not a capture, and the queen stays where she is.
 */
export function applyGolfSwing(s: GameState, now: number): GolfOutcome | null {
  const golf = moveSet(s).golf;
  if (!golf || !s.mech) return null;
  const mechId = s.mech;
  const queen = nearest(golf.queens, golf.mech);
  const next = cloneState(s);
  removePiece(next, mechId);
  next.epSquare = null;
  // A piece left the board for good: like an event, no position can repeat.
  next.halfmoveClock = 0;
  next.turn = 'b';
  next.lastAction = [golf.mech];
  const clips: ClipId[] = ['golf_1', 'golf_2', ...countVictimTurn(next)];

  const chess = chessFor(next);
  const set = moveSet(next, chess);
  next.repetition = [positionKey(next, set.legal)];
  next.result = evaluateEnd(next, chess, set);
  next.moveList = [...s.moveList, entry(s.fullmoveNumber, 'w', `Golf Swing (${golf.mech})`)];
  next.clocks = switchTo(next.clocks, next.result ? null : next.turn, now);

  const descriptor: CutsceneDescriptor = {
    eventId: 'golfSwing',
    params: { queen, queenId: pieceAt(s, queen)!.id, mech: golf.mech, mechId },
    clips,
  };
  return { state: next, clips, cutscene: () => descriptor };
}

function nearest(squares: readonly Square[], to: Square): Square {
  const d = (a: Square) => Math.max(Math.abs(a.charCodeAt(0) - to.charCodeAt(0)), Math.abs(Number(a[1]) - Number(to[1])));
  return [...squares].sort((a, b) => d(a) - d(b))[0]!;
}
