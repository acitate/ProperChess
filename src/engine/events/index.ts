import type { ClipId } from '../../shared/clips';
import type { CutsceneDescriptor, EventId } from '../../shared/events';
import type { Color, Square } from '../../shared/types';
import { switchTo } from '../clocks';
import { dropUnsupportedCastlingRights } from '../game';
import { evaluateEnd } from '../gameEnd';
import { entry } from '../notation';
import { canAct } from '../modifiers';
import { chessFor, isAttacked, moveSet, positionKey } from '../rules';
import { cloneState, piecesOf } from '../state';
import type { GameState } from '../state';
import { airStrike } from './airStrike';
import { bishopSchism } from './bishopSchism';
import { cardboardKing } from './cardboardKing';
import { horseRunsAway } from './horseRunsAway';
import { spySoldier } from './spySoldier';
import { wololo } from './wololo';
import { christmasTruce } from './christmasTruce';
import { lightsOut } from './lightsOut';
import { pawnStrike } from './pawnStrike';
import { hrPromotion } from './hrPromotion';
import { megachessatron } from './megachessatron';
import { queenInsurance } from './queenInsurance';
import { rookInversion } from './rookInversion';
import type { EventDef } from './types';

/** Events in the order the troller's panel lists them. */
const DEFS: readonly EventDef[] = [
  rookInversion,
  spySoldier,
  bishopSchism,
  wololo,
  christmasTruce,
  megachessatron,
  cardboardKing,
  horseRunsAway,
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
  const def = candidates(s, id, opts);
  if (!def) return [];
  const inputs = def.inputs(s);
  return opts.force ? inputs : inputs.filter((input) => isValidInput(s, def, input));
}

/** Whether the panel lists the event: stops at the first valid input. */
export function isEventAvailable(s: GameState, id: EventId): boolean {
  const def = candidates(s, id, {});
  return def ? def.inputs(s).some((input) => isValidInput(s, def, input)) : false;
}

/** The event's definition if its own conditions allow it now. */
function candidates(s: GameState, id: EventId, opts: EventOptions): EventDef | null {
  const def = BY_ID.get(id);
  if (!def || s.result || s.turn !== 'b') return null;
  if (opts.force) return def;
  if (!def.gate(s)) return null;
  if (!def.repeatable && (s.usedEvents[id] ?? 0) > 0) return null;
  return def;
}

function isValidInput(s: GameState, def: EventDef, input: readonly Square[]): boolean {
  const after = afterEvent(s, def, input);
  return isValidAfterEvent(after) && (def.allowedAfter?.(after) ?? true);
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
  const def = BY_ID.get(id);
  if (!def) return [];
  const k = def.unorderedFrom ?? Infinity;
  const out = new Set<Square>();
  for (const input of validInputs(s, id, opts)) {
    if (input.length <= picked.length) continue;
    const ordered = picked.slice(0, k).every((sq, i) => input[i] === sq);
    const rest = input.slice(k);
    if (!ordered || !picked.slice(k).every((sq) => rest.includes(sq))) continue;
    if (picked.length < k) out.add(input[picked.length]!);
    else for (const sq of rest) if (!picked.includes(sq)) out.add(sq);
  }
  return [...out];
}

/** Whether the squares picked so far make a complete, valid input. */
export function isCompleteInput(
  s: GameState,
  id: EventId,
  picked: readonly Square[],
  opts: EventOptions = {},
): boolean {
  const def = BY_ID.get(id);
  if (!def) return false;
  const key = canonical(def, picked);
  return validInputs(s, id, opts).some((input) => canonical(def, input) === key);
}

/** An input as a comparable key; picks that are a set are sorted. */
function canonical(def: EventDef, input: readonly Square[]): string {
  const k = def.unorderedFrom ?? input.length;
  return [...input.slice(0, k), ...[...input.slice(k)].sort()].join(',');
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
  if (!isCompleteInput(s, id, input, opts)) return null;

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
  const set = moveSet(next, chess);
  next.repetition = [positionKey(next, set.legal)];
  next.result = evaluateEnd(next, chess, set);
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
  return canAct(moveSet({ ...next, result: null }, chess));
}
