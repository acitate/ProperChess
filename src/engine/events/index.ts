import type { ClipId } from '../../shared/clips';
import type { CutsceneDescriptor, EventId } from '../../shared/events';
import type { Color, Square } from '../../shared/types';
import { switchTo } from '../clocks';
import { dropUnsupportedCastlingRights } from '../game';
import { evaluateEnd } from '../gameEnd';
import { entry } from '../notation';
import { chessFor, isAttacked, legalMoves, positionKey } from '../rules';
import { cloneState, piecesOf } from '../state';
import type { GameState } from '../state';
import { airStrike } from './airStrike';
import { christmasTruce } from './christmasTruce';
import { lightsOut } from './lightsOut';
import { pawnStrike } from './pawnStrike';
import { hrPromotion } from './hrPromotion';
import { queenInsurance } from './queenInsurance';
import { rookInversion } from './rookInversion';
import type { EventDef } from './types';

/** Events in the order the troller's panel lists them. */
const DEFS: readonly EventDef[] = [
  rookInversion,
  christmasTruce,
  pawnStrike,
  lightsOut,
  airStrike,
  queenInsurance,
  hrPromotion,
];

const BY_ID = new Map<EventId, EventDef>(DEFS.map((d) => [d.id, d]));

export const IMPLEMENTED_EVENTS: readonly EventId[] = DEFS.map((d) => d.id);

export function eventDef(id: EventId): EventDef | undefined {
  return BY_ID.get(id);
}

export interface EventOptions {
  /** Development only: skip the event's conditions and validation. */
  force?: boolean;
}

export interface EventOutcome {
  state: GameState;
  clips: ClipId[];
  /** The cutscene as `viewer` may see it. */
  cutscene(viewer: Color): CutsceneDescriptor;
}

/** Event types used so far; a second Rook Inversion does not count again. */
export function distinctEventsUsed(s: GameState): number {
  return Object.values(s.usedEvents).filter((n) => n > 0).length;
}

/** Inputs the troller may pick right now for this event (empty: not available). */
export function validInputs(s: GameState, id: EventId, opts: EventOptions = {}): Square[][] {
  const def = BY_ID.get(id);
  if (!def || s.result || s.turn !== 'b') return [];
  const inputs = def.inputs(s);
  if (opts.force) return inputs;
  if (!def.gate(s)) return [];
  if (!def.repeatable && (s.usedEvents[id] ?? 0) > 0) return [];
  return inputs.filter((input) => {
    const after = afterEvent(s, def, input);
    return isValidAfterEvent(after) && (def.allowedAfter?.(after) ?? true);
  });
}

export function isEventAvailable(s: GameState, id: EventId): boolean {
  return validInputs(s, id).length > 0;
}

/** Events the troller's panel lists right now. */
export function availableEvents(s: GameState): EventId[] {
  return DEFS.filter((d) => isEventAvailable(s, d.id)).map((d) => d.id);
}

/** Squares the troller may pick next, given the squares picked so far. */
export function nextTargets(
  s: GameState,
  id: EventId,
  picked: readonly Square[],
  opts: EventOptions = {},
): Square[] {
  const out = new Set<Square>();
  for (const input of validInputs(s, id, opts)) {
    if (input.length > picked.length && picked.every((sq, i) => input[i] === sq)) {
      out.add(input[picked.length]!);
    }
  }
  return [...out];
}

/** Use an event in place of Black's move. Returns null if it is not allowed. */
export function applyEvent(
  s: GameState,
  id: EventId,
  input: readonly Square[],
  now: number,
  opts: EventOptions = {},
): EventOutcome | null {
  const def = BY_ID.get(id);
  if (!def) return null;
  const allowed = validInputs(s, id, opts).some(
    (cand) => cand.length === input.length && cand.every((sq, i) => sq === input[i]),
  );
  if (!allowed) return null;

  const next = afterEvent(s, def, input);
  const clips = def.clips(s, input);
  next.usedEvents = { ...next.usedEvents, [id]: (s.usedEvents[id] ?? 0) + 1 };
  next.lastAction = def.highlight ? def.highlight(s, input) : [...input];
  next.moveList = [...s.moveList, entry(s.fullmoveNumber, 'b', def.label(s, input))];
  next.clocks = switchTo(next.clocks, next.result ? null : next.turn, now);
  return { state: next, clips, cutscene: (viewer) => def.cutscene(s, input, viewer, clips) };
}

/**
 * The event's change plus what every event does: castling rights follow the
 * pieces, en passant is cleared, the 50-move count and repetition history
 * restart, and it becomes White's turn.
 */
function afterEvent(s: GameState, def: EventDef, input: readonly Square[]): GameState {
  const next = cloneState(s);
  def.apply(next, input);
  dropUnsupportedCastlingRights(next);
  next.epSquare = null;
  next.halfmoveClock = 0;
  next.turn = 'w';
  next.fullmoveNumber += 1;
  if (piecesOf(next, 'w', 'k').length !== 1 || piecesOf(next, 'b', 'k').length !== 1) {
    // Invalid (rejected by validation); no FEN can be built without both kings.
    next.repetition = [];
    return next;
  }
  const chess = chessFor(next);
  const moves = legalMoves(next, chess);
  next.repetition = [positionKey(next, moves)];
  next.result = evaluateEnd(next, chess, moves);
  return next;
}

/**
 * An event may be used only if afterwards both kings are on the board,
 * Black's king is not in check, and White has a legal move.
 */
export function isValidAfterEvent(next: GameState): boolean {
  const wk = piecesOf(next, 'w', 'k');
  const bk = piecesOf(next, 'b', 'k');
  if (wk.length !== 1 || bk.length !== 1) return false;
  const chess = chessFor(next);
  if (isAttacked(next, bk[0]!.square, 'w', chess)) return false;
  // Count White's moves even if the event ended the game another way (e.g.
  // insufficient material): only checkmate and stalemate are ruled out.
  return legalMoves({ ...next, result: null }, chess).length > 0;
}
