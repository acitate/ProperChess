import { describe, expect, it } from 'vitest';
import { applyEvent, isEventAvailable, nextTargets } from '../../src/engine/events';
import { applyFinale, finaleAvailable } from '../../src/engine/events/finale';
import { applyGolfSwing, applyMove } from '../../src/engine/game';
import { projectView } from '../../src/engine/projection';
import { moveSet } from '../../src/engine/rules';
import { stateFromSetup } from '../../src/engine/setup';
import type { SetupFlags } from '../../src/engine/setup';
import { createInitialState, pieceAt } from '../../src/engine/state';
import type { GameState } from '../../src/engine/state';
import type { Square } from '../../src/shared/types';

const PLAYERS = { w: { label: 'White', rating: 1200 }, b: { label: 'Black', rating: 1300 } };
const setup = (fen: string, flags?: SetupFlags) => stateFromSetup(fen, flags);
const move = (s: GameState, from: string, to: string) => {
  const out = applyMove(s, { from: from as Square, to: to as Square }, 0);
  if (!out) throw new Error(`${from}-${to} refused`);
  return out.state;
};
const moves = (s: GameState) => moveSet(s).legal.map((m) => `${m.from}${m.to}`);

describe('Megachessatron', () => {
  const PAWNS = '4k3/pppp4/8/8/8/8/4P3/3QK3 b - - 0 9';

  it('needs 4 Black pawns', () => {
    expect(isEventAvailable(setup(PAWNS), 'megachessatron')).toBe(true);
    expect(isEventAvailable(setup('4k3/ppp5/8/8/8/8/4P3/3QK3 b - - 0 9'), 'megachessatron')).toBe(false);
  });

  it('takes an anchor and then 3 more pawns in any order', () => {
    const s = setup(PAWNS);
    expect(nextTargets(s, 'megachessatron', ['b7']).sort()).toEqual(['a7', 'c7', 'd7']);
    expect(nextTargets(s, 'megachessatron', ['b7', 'd7']).sort()).toEqual(['a7', 'c7']);
    const a = applyEvent(s, 'megachessatron', ['b7', 'd7', 'a7', 'c7'], 0)!;
    const b = applyEvent(s, 'megachessatron', ['b7', 'a7', 'c7', 'd7'], 0)!;
    expect(a.state.pieces).toEqual(b.state.pieces);
  });

  it('turns the anchor into the mech and removes the other three', () => {
    const s = setup(PAWNS);
    const id = pieceAt(s, 'b7')!.id;
    const out = applyEvent(s, 'megachessatron', ['b7', 'a7', 'c7', 'd7'], 0)!;
    expect(out.state.pieces[id]).toMatchObject({ type: 'q', color: 'b', square: 'b7' });
    expect(out.state.mech).toBe(id);
    expect(['a7', 'c7', 'd7'].map((sq) => pieceAt(out.state, sq as Square))).toEqual([undefined, undefined, undefined]);
    expect(projectView(out.state, 'w', 0, PLAYERS).pieces.find((p) => p.id === id)!.look).toBe('mech');
  });

  it('adds the golf-club hint line only when White has a queen', () => {
    expect(applyEvent(setup(PAWNS), 'megachessatron', ['b7', 'a7', 'c7', 'd7'], 0)!.clips).toEqual([
      'mech_1',
      'mech_2',
      'mech_3',
      'mech_queen_hint',
    ]);
    const noQueen = setup('4k3/pppp4/8/8/8/8/4P3/4K3 b - - 0 9');
    expect(applyEvent(noQueen, 'megachessatron', ['b7', 'a7', 'c7', 'd7'], 0)!.clips).toEqual([
      'mech_1',
      'mech_2',
      'mech_3',
    ]);
  });
});

describe('the mech', () => {
  it('can never be captured by White, not even by the king', () => {
    // The mech on d2 next to White's king, undefended; White's rook could take it too.
    const s = setup('4k3/8/8/8/8/8/3q4/R3K3 w - - 0 20', { mech: 'd2' });
    const ms = moves(s);
    expect(ms).not.toContain('e1d2');
    expect(ms.some((m) => m.endsWith('d2'))).toBe(false);
    const plain = setup('4k3/8/8/8/8/8/3q4/R3K3 w - - 0 20');
    expect(moves(plain)).toContain('e1d2');
  });

  // Nf2 is a double check (the knight, and the mech on c1 unveiled): mate if allowed.
  const DOUBLE = '4k3/8/8/8/8/Q7/6PP/2qn3K b - - 0 20';

  it('may not mate (as one of the checkers) while White has a queen', () => {
    const s = setup(DOUBLE, { mech: 'c1' });
    expect(moves(s)).not.toContain('d1f2');
    expect(moves(s)).toContain('d1e3');
  });

  it('may mate once White has no queen', () => {
    const s = setup(DOUBLE.replace('Q7', '8'), { mech: 'c1' });
    expect(moves(s)).toContain('d1f2');
    expect(move(s, 'd1', 'f2').result).toEqual({ winner: 'b', reason: 'checkmate' });
  });

  it('is an ordinary queen for the rest of the rules', () => {
    // Without the mech flag the same move simply mates.
    expect(move(setup(DOUBLE), 'd1', 'f2').result).toEqual({ winner: 'b', reason: 'checkmate' });
  });
});

describe('Golf Swing', () => {
  // The mech checks along the first rank; White's queen cannot help otherwise.
  const BACK_RANK = '4k3/8/8/8/8/Q7/6PP/4q2K w - - 0 20';

  it('is offered only with the mech on the board and a White queen', () => {
    const s = setup('4k3/8/3q4/8/8/8/8/Q3K3 w - - 0 20', { mech: 'd6' });
    expect(projectView(s, 'w', 0, PLAYERS).golf).toEqual({ mech: 'd6', queens: ['a1'] });
    expect(projectView(s, 'b', 0, PLAYERS).golf).toBeNull();
    expect(moveSet(setup('4k3/8/3q4/8/8/8/8/Q3K3 w - - 0 20')).golf).toBeNull();
    expect(moveSet(setup('4k3/8/3q4/8/8/8/8/R3K3 w - - 0 20', { mech: 'd6' })).golf).toBeNull();
  });

  it('is illegal if White’s king would still be in check', () => {
    // The rook on e8 checks White's king; removing the mech does not help.
    const s = setup('4r1k1/8/3q4/8/8/8/8/Q3K3 w - - 0 20', { mech: 'd6' });
    expect(moveSet(s).golf).toBeNull();
  });

  it('counts as a legal move for checkmate and stalemate', () => {
    const s = setup(BACK_RANK, { mech: 'e1' });
    expect(moveSet(s).legal).toEqual([]);
    expect(moveSet(s).golf).not.toBeNull();
    // So Black's mech move that led here was not mate.
    const before = setup('6k1/8/8/8/8/Q7/4q1PP/7K b - - 0 20', { mech: 'e2' });
    const after = move(before, 'e2', 'e1');
    expect(after.moveList.at(-1)!.text).toBe('Qe1+');
    expect(after.result).toBeNull();
    expect(moveSet(after).legal).toEqual([]);
  });

  it('removes the mech, keeps the queen in place, and is written with the mech’s square', () => {
    const s = setup(BACK_RANK, { mech: 'e1' });
    const out = applyGolfSwing(s, 0)!;
    expect(out.state.mech).toBeNull();
    expect(pieceAt(out.state, 'e1')).toBeUndefined();
    expect(pieceAt(out.state, 'a3')).toMatchObject({ type: 'q', color: 'w' });
    expect(out.state.turn).toBe('b');
    expect(out.state.moveList.at(-1)).toEqual({ moveNumber: 20, color: 'w', text: 'Golf Swing (e1)' });
    expect(out.clips).toEqual(['golf_1', 'golf_2']);
    expect(out.cutscene('w')).toMatchObject({ eventId: 'golfSwing', params: { queen: 'a3', mech: 'e1' } });
  });

  it('stays allowed during the Truce (it is not a capture)', () => {
    const s = setup(BACK_RANK, { mech: 'e1' });
    s.modifiers = [{ kind: 'truce', turnsLeft: 2 }];
    expect(moveSet(s).golf).not.toBeNull();
    const out = applyGolfSwing(s, 0)!;
    expect(out.clips).toEqual(['golf_1', 'golf_2']);
    expect(out.state.modifiers).toEqual([{ kind: 'truce', turnsLeft: 1 }]);
  });

  it('is refused when it is not available', () => {
    expect(applyGolfSwing(setup('4k3/8/3q4/8/8/8/8/R3K3 w - - 0 20', { mech: 'd6' }), 0)).toBeNull();
  });
});

describe('Finale', () => {
  it('opens on Black’s turn once the threshold of distinct event types is reached', () => {
    const at = (used: Record<string, number>, threshold = 3, turn = 'b') =>
      finaleAvailable(setup(`4k3/8/8/8/8/8/8/4K3 ${turn} - - 0 20`, { usedEvents: used, finaleThreshold: threshold }));
    expect(at({ airStrike: 1, lightsOut: 1 })).toBe(false);
    expect(at({ airStrike: 1, lightsOut: 1, wololo: 1 })).toBe(true);
    expect(at({ airStrike: 1, lightsOut: 1, wololo: 1 }, 3, 'w')).toBe(false);
    // Rook Inversion used twice still counts once.
    expect(at({ rookInversion: 2, lightsOut: 1 })).toBe(false);
    expect(at({}, 0)).toBe(true);
    expect(finaleAvailable(createInitialState({ settings: { finaleThreshold: 0 } }))).toBe(false); // White to move
  });

  it('ends the game with Black winning by urination', () => {
    const s = setup('4k3/8/8/8/8/8/8/4K3 b - - 0 20', { finaleThreshold: 0 });
    const out = applyFinale(s, 0)!;
    expect(out.state.result).toEqual({ winner: 'b', reason: 'urination' });
    expect(out.state.moveList.at(-1)).toEqual({ moveNumber: 20, color: 'b', text: 'Urination' });
    expect(out.clips).toEqual(['finale_1', 'finale_2', 'finale_3', 'finale_4']);
    expect(out.state.clocks.running).toBeNull();
    expect(applyFinale(out.state, 0)).toBeNull();
  });
});
