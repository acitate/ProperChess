import { describe, expect, it } from 'vitest';
import {
  applyEvent,
  availableEvents,
  distinctEventsUsed,
  isEventAvailable,
  nextTargets,
  validInputs,
} from '../../src/engine/events';
import { applyMove } from '../../src/engine/game';
import { toFen } from '../../src/engine/fen';
import { chessFor } from '../../src/engine/rules';
import { stateFromSetup } from '../../src/engine/setup';
import type { SetupFlags } from '../../src/engine/setup';
import { pieceAt } from '../../src/engine/state';
import type { GameState } from '../../src/engine/state';
import { CLIP_IDS } from '../../src/shared/clips';
import type { EventId } from '../../src/shared/events';
import type { Square } from '../../src/shared/types';

const NOW = 5000;

function use(s: GameState, id: EventId, input: Square[], force = false): GameState {
  const out = applyEvent(s, id, input, NOW, { force });
  if (!out) throw new Error(`${id} ${input.join(',')} refused`);
  for (const c of out.clips) expect(CLIP_IDS).toContain(c);
  // The derived position is always one chess.js accepts.
  expect(() => chessFor(out.state)).not.toThrow();
  return out.state;
}

const setup = (fen: string, flags?: SetupFlags) => stateFromSetup(fen, flags);

/** A quiet middlegame position with Black to move at move 10, castling rights intact. */
const MID = 'r3k2r/ppp2ppp/2nqbn2/3pp3/3PP3/2NQBN2/PPP2PPP/R3K2R b KQkq - 4 10';

describe('every event', () => {
  it('is only offered on Black’s turn and before the game ends', () => {
    const white = setup(MID.replace(' b ', ' w '));
    expect(availableEvents(white)).toEqual([]);
    const over = setup(MID);
    over.result = { winner: 'w', reason: 'resignation' };
    expect(availableEvents(over)).toEqual([]);
  });

  it('does the shared bookkeeping: turn, move number, en passant, counters, repetition', () => {
    const s = setup('r3k2r/pppp1ppp/8/8/3Pp3/8/PPP1PPPP/R3K2R b KQkq d3 7 10');
    s.repetition = ['a', 'b', 'c'];
    const next = use(s, 'airStrike', ['a1']);
    expect(next.turn).toBe('w');
    expect(next.fullmoveNumber).toBe(11);
    expect(next.epSquare).toBeNull();
    expect(next.halfmoveClock).toBe(0);
    expect(next.repetition).toHaveLength(1);
    expect(next.castling.w).toEqual({ k: true, q: false });
    expect(next.castling.b).toEqual({ k: true, q: true });
    expect(next.clocks.running).toBe('w');
    expect(next.moveList.at(-1)).toEqual({ moveNumber: 10, color: 'b', text: 'Air Strike (a1)' });
    expect(next.lastAction).toEqual(['a1']);
  });

  it('can be used once per game, and counts once toward the finale', () => {
    const s = use(setup(MID), 'airStrike', ['a1']);
    const back = applyMove(s, { from: 'e1', to: 'd1' }, NOW)!.state;
    expect(isEventAvailable(back, 'airStrike')).toBe(false);
    expect(distinctEventsUsed(back)).toBe(1);
  });

  it('never leaves White without a legal move', () => {
    // White's king is boxed in and the a2 pawn is blocked: only the bishop can move.
    const s = setup('7B/8/8/8/8/p7/P1k5/K7 b - - 0 10');
    expect(nextTargets(s, 'airStrike', [])).toEqual(['a2']);
    // Forcing it (debug panel) skips validation.
    expect(nextTargets(s, 'airStrike', [], { force: true }).sort()).toEqual(['a2', 'h8']);
  });

  it('must get Black’s king out of check if it is in check', () => {
    // The e1 rook checks Black's king: only bombing it is allowed.
    const s = setup('4k3/8/8/8/8/8/1N6/K3R3 b - - 0 12');
    expect(nextTargets(s, 'airStrike', [])).toEqual(['e1']);
    expect(isEventAvailable(s, 'rookInversion')).toBe(false);
  });

  it('may give check', () => {
    const s = setup('4k3/8/8/8/8/5p2/8/7K b - - 0 3');
    const next = use(s, 'hrPromotion', ['f3']);
    expect(chessFor(next).inCheck()).toBe(true);
    expect(next.result).toBeNull();
  });
});

describe('Rook Inversion', () => {
  it('offers each rook that is not inverted yet, any number of times', () => {
    let s = setup(MID);
    expect(nextTargets(s, 'rookInversion', []).sort()).toEqual(['a8', 'h8']);
    s = use(s, 'rookInversion', ['a8']);
    const rookId = pieceAt(s, 'a8')!.id;
    expect(s.inverted).toEqual([rookId]);
    s = applyMove(s, { from: 'a2', to: 'a3' }, NOW)!.state;
    expect(nextTargets(s, 'rookInversion', [])).toEqual(['h8']);
    s = use(s, 'rookInversion', ['h8']);
    s = applyMove(s, { from: 'a3', to: 'a4' }, NOW)!.state;
    expect(isEventAvailable(s, 'rookInversion')).toBe(false);
    expect(s.usedEvents.rookInversion).toBe(2);
    expect(distinctEventsUsed(s)).toBe(1);
  });

  it('changes nothing else on the board, and the flag follows the rook', () => {
    const s = setup(MID);
    const next = use(s, 'rookInversion', ['h8']);
    expect(toFen(next).split(' ')[0]).toBe(toFen(s).split(' ')[0]);
    const id = pieceAt(next, 'h8')!.id;
    const moved = applyMove(next, { from: 'a2', to: 'a3' }, NOW)!.state;
    const castled = applyMove(moved, { from: 'e8', to: 'g8' }, NOW)!.state;
    expect(castled.pieces[id]!.square).toBe('f8');
    expect(castled.inverted).toEqual([id]);
  });

  it('plays the full commentary only the first time', () => {
    let s = setup(MID);
    expect(applyEvent(s, 'rookInversion', ['a8'], NOW)!.clips).toEqual(['rook_1', 'rook_2', 'rook_3']);
    s = use(s, 'rookInversion', ['a8']);
    s = applyMove(s, { from: 'a2', to: 'a3' }, NOW)!.state;
    expect(applyEvent(s, 'rookInversion', ['h8'], NOW)!.clips).toEqual(['rook_1']);
  });
});

describe('Air Strike', () => {
  it('is offered from move 10, on any White piece but the king', () => {
    expect(isEventAvailable(setup(MID.replace(/10$/, '9')), 'airStrike')).toBe(false);
    const s = setup(MID);
    const targets = nextTargets(s, 'airStrike', []);
    expect(targets).toHaveLength(14);
    expect(targets).not.toContain('e1');
  });

  it('removes the piece and leaves a crater', () => {
    const s = setup(MID);
    const next = use(s, 'airStrike', ['d3']);
    expect(pieceAt(next, 'd3')).toBeUndefined();
    expect(next.craters).toEqual(['d3']);
    expect(Object.keys(next.pieces)).toHaveLength(Object.keys(s.pieces).length - 1);
  });

  it('is not offered when White has only the king', () => {
    expect(isEventAvailable(setup('4k3/8/8/8/8/8/8/4K2q b - - 0 20'), 'airStrike')).toBe(false);
  });
});

describe('Queen Insurance', () => {
  const QUEENS = '3qk3/7p/8/3Q4/8/8/P7/4K3 w - - 0 1';

  it('is not offered while the original queen is on the board', () => {
    const s = applyMove(setup(QUEENS), { from: 'e1', to: 'f1' }, NOW)!.state;
    expect(isEventAvailable(s, 'queenInsurance')).toBe(false);
  });

  it('is not offered when Black never had a queen', () => {
    expect(isEventAvailable(setup('4k3/8/8/8/8/8/8/3QK3 b - - 0 1'), 'queenInsurance')).toBe(false);
  });

  it('is offered after the original queen is captured, and places a new queen on d8', () => {
    const s = applyMove(setup(QUEENS), { from: 'd5', to: 'd8' }, NOW)!.state;
    // The White queen took on d8: d8 must be empty first.
    expect(isEventAvailable(s, 'queenInsurance')).toBe(false);
    const away = applyMove(s, { from: 'e8', to: 'd8' }, NOW)!.state; // Kxd8
    const back = applyMove(away, { from: 'a2', to: 'a3' }, NOW)!.state;
    const kingOff = applyMove(back, { from: 'd8', to: 'c7' }, NOW)!.state;
    const w = applyMove(kingOff, { from: 'a3', to: 'a4' }, NOW)!.state;
    expect(w.originalQueenCaptured).toBe(true);
    expect(isEventAvailable(w, 'queenInsurance')).toBe(true);
    const next = use(w, 'queenInsurance', []);
    const q = pieceAt(next, 'd8')!;
    expect(q).toMatchObject({ type: 'q', color: 'b' });
    expect(next.originalQueen).toBeNull();
    expect(next.lastAction).toEqual(['d8']);
    expect(next.moveList.at(-1)!.text).toBe('Queen Insurance');
  });

  it('is not offered when d8 is occupied', () => {
    const s = setup('3nk3/8/8/8/8/8/8/4K3 b - - 0 5', { originalQueenCaptured: true });
    expect(isEventAvailable(s, 'queenInsurance')).toBe(false);
    const free = setup('4k3/8/8/8/8/8/8/4K3 b - - 0 5', { originalQueenCaptured: true });
    expect(validInputs(free, 'queenInsurance')).toEqual([[]]);
  });
});

describe('HR Promotion', () => {
  it('is offered for Black pawns on ranks 2 and 3 only', () => {
    const s = setup('4k3/8/8/8/p7/1p6/2p4P/K7 b - - 0 30');
    expect(nextTargets(s, 'hrPromotion', []).sort()).toEqual(['b3', 'c2']);
  });

  it('turns the pawn into a queen, keeping its id and dropping any disguise', () => {
    const s = setup('4k3/8/8/8/8/1p6/8/7K b - - 0 30');
    const id = pieceAt(s, 'b3')!.id;
    s.disguises[id] = 'cardboard';
    const next = use(s, 'hrPromotion', ['b3']);
    expect(next.pieces[id]).toMatchObject({ type: 'q', color: 'b', square: 'b3' });
    expect(next.disguises[id]).toBeUndefined();
  });

  it('is not offered when the new queen would stalemate White', () => {
    // A queen on b3 takes a2, b1 and b2 from White's lone king on a1.
    expect(isEventAvailable(setup('4k3/8/8/8/8/1p6/8/K7 b - - 0 30'), 'hrPromotion')).toBe(false);
    // With a pawn that can still move, it is fine.
    expect(isEventAvailable(setup('4k3/8/8/8/8/1p6/7P/K7 b - - 0 30'), 'hrPromotion')).toBe(true);
  });
});
