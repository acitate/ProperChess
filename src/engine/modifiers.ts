import type { ClipId } from '../shared/clips';
import type { Square } from '../shared/types';
import type { EngineMove } from './rules';
import { pieceAt, piecesOf } from './state';
import type { GameState, Modifier, ModifierKind } from './state';

/**
 * Modifiers restrict the victim (White) on their turns: Truce (no captures),
 * Strike (no pawn moves), Outage (no rule change, the board is hidden).
 * A modifier set for N turns covers White's next N turns.
 */

/** Victim turns each modifier lasts. */
export const MODIFIER_TURNS: Record<ModifierKind, number> = { truce: 2, strike: 2, outage: 1 };

/** Line played after the victim's last turn under each modifier. */
const END_CLIPS: Record<ModifierKind, ClipId> = {
  truce: 'truce_end',
  strike: 'strike_end',
  outage: 'lights_back',
};

export function hasModifier(s: GameState, kind: ModifierKind): boolean {
  return s.modifiers.some((m) => m.kind === kind && m.turnsLeft > 0);
}

export function addModifier(s: GameState, kind: ModifierKind): void {
  const m: Modifier = { kind, turnsLeft: MODIFIER_TURNS[kind] };
  s.modifiers = [...s.modifiers.filter((x) => x.kind !== kind), m];
}

export interface MoveSet {
  /** Moves the side to move may make. */
  legal: EngineMove[];
  /** White moves refused by the Truce: shown to the victim, refused with a line when tried. */
  refused: EngineMove[];
  /** Squares of striking pawns: selecting one shows no moves and plays a line. */
  reactions: Square[];
  /** The Golf Swing, when White may use it now: the mech's square and White's queens. */
  golf: GolfSwing | null;
}

export interface GolfSwing {
  mech: Square;
  queens: Square[];
}

/** Whether the side to move has anything to do: a move or the Golf Swing. */
export function canAct(set: MoveSet): boolean {
  return set.legal.length > 0 || set.golf !== null;
}

/**
 * Apply the active modifiers to White's moves. If nothing would be left,
 * every modifier is lifted for this turn (the turn still counts).
 */
export function restrictMoves(s: GameState, all: EngineMove[], golf: GolfSwing | null = null): MoveSet {
  const truce = hasModifier(s, 'truce');
  const strike = hasModifier(s, 'strike');
  if (s.turn !== 'w' || (!truce && !strike)) return { legal: all, refused: [], reactions: [], golf };

  const isPawnMove = (m: EngineMove) => pieceAt(s, m.from)?.type === 'p';
  const isCapture = (m: EngineMove) => m.capturedId !== undefined;
  const legal = all.filter((m) => !(strike && isPawnMove(m)) && !(truce && isCapture(m)));
  // The Golf Swing is not a capture and not a pawn move: it stays allowed, and counts.
  if (legal.length === 0 && !golf) return { legal: all, refused: [], reactions: [], golf };

  // A striking pawn shows no moves at all, so its captures are not "refused".
  const refused = truce ? all.filter((m) => isCapture(m) && !(strike && isPawnMove(m))) : [];
  const reactions = strike ? piecesOf(s, 'w', 'p').map((p) => p.square) : [];
  return { legal, refused, reactions, golf };
}

/**
 * After a victim turn: count it toward every modifier and drop the ones
 * that are over. Returns the lines for the modifiers that just ended.
 */
export function countVictimTurn(s: GameState): ClipId[] {
  const ended: ClipId[] = [];
  const left: Modifier[] = [];
  for (const m of s.modifiers) {
    const turnsLeft = m.turnsLeft - 1;
    if (turnsLeft > 0) left.push({ ...m, turnsLeft });
    else ended.push(END_CLIPS[m.kind]);
  }
  s.modifiers = left;
  return ended;
}
