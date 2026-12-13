import type { ClipId } from '../shared/clips';
import { isClipId } from '../shared/clips';
import { EVENT_IDS } from '../shared/events';
import type { EventId } from '../shared/events';
import type { Square } from '../shared/types';
import { isSquare } from '../shared/types';
import { pieceAt, stateFromFen } from './state';
import type { GameState } from './state';

/**
 * Extra state on top of a FEN, written with squares instead of piece ids.
 * Used by tests and the development debug panel.
 */
export interface SetupFlags {
  inverted?: Square[];
  craters?: Square[];
  usedEvents?: Partial<Record<EventId, number>>;
  originalQueenCaptured?: boolean;
  playedClips?: ClipId[];
  /** Square of the mech (a Black queen there). */
  mech?: Square;
  finaleThreshold?: number;
}

export function stateFromSetup(fen: string, flags: SetupFlags = {}): GameState {
  const s = stateFromFen(fen);
  for (const sq of flags.inverted ?? []) {
    const p = pieceAt(s, sq);
    if (!p) throw new Error(`No piece on ${sq} to invert`);
    s.inverted.push(p.id);
  }
  s.craters = [...(flags.craters ?? [])];
  for (const [id, n] of Object.entries(flags.usedEvents ?? {})) s.usedEvents[id] = n;
  if (flags.originalQueenCaptured) {
    s.originalQueen = null;
    s.originalQueenCaptured = true;
  }
  s.playedClips.clips = [...(flags.playedClips ?? [])];
  if (flags.mech) {
    const m = pieceAt(s, flags.mech);
    if (!m || m.type !== 'q' || m.color !== 'b') throw new Error(`The mech must be a Black queen (${flags.mech})`);
    s.mech = m.id;
    if (s.originalQueen === m.id) s.originalQueen = null;
  }
  if (flags.finaleThreshold !== undefined) s.settings.finaleThreshold = flags.finaleThreshold;
  return s;
}

/** Read flags typed by hand (debug panel); throws with a readable message. */
export function parseSetupFlags(text: string): SetupFlags {
  if (!text.trim()) return {};
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== 'object' || raw === null) throw new Error('Flags must be a JSON object');
  const r = raw as Record<string, unknown>;
  const flags: SetupFlags = {};
  const squares = (key: string): Square[] | undefined => {
    const v = r[key];
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || !v.every(isSquare)) throw new Error(`${key} must be a list of squares`);
    return v;
  };
  const inverted = squares('inverted');
  if (inverted) flags.inverted = inverted;
  const craters = squares('craters');
  if (craters) flags.craters = craters;
  if (r.usedEvents !== undefined) {
    const u = r.usedEvents as Record<string, unknown>;
    if (typeof u !== 'object' || u === null) throw new Error('usedEvents must be an object');
    flags.usedEvents = {};
    for (const [k, n] of Object.entries(u)) {
      if (!(EVENT_IDS as readonly string[]).includes(k) || typeof n !== 'number') {
        throw new Error(`usedEvents: bad entry ${k}`);
      }
      flags.usedEvents[k as EventId] = n;
    }
  }
  if (r.originalQueenCaptured !== undefined) flags.originalQueenCaptured = r.originalQueenCaptured === true;
  if (r.mech !== undefined) {
    if (!isSquare(r.mech)) throw new Error('mech must be a square');
    flags.mech = r.mech;
  }
  if (r.finaleThreshold !== undefined) {
    const n = r.finaleThreshold;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 13) throw new Error('finaleThreshold: 0 to 13');
    flags.finaleThreshold = n;
  }
  if (r.playedClips !== undefined) {
    if (!Array.isArray(r.playedClips) || !r.playedClips.every(isClipId)) {
      throw new Error('playedClips must be a list of clip ids');
    }
    flags.playedClips = r.playedClips;
  }
  return flags;
}
