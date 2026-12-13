import { describe, expect, it } from 'vitest';
import { toFen } from '../../src/engine/fen';
import { applyMove, startGame } from '../../src/engine/game';
import { legalMoves } from '../../src/engine/rules';
import { createInitialState, stateFromFen } from '../../src/engine/state';
import { idAt, playSan } from '../helpers';

describe('legal moves', () => {
  it('has 20 moves from the start position', () => {
    expect(legalMoves(createInitialState())).toHaveLength(20);
  });

  it('rejects an illegal move and leaves the state alone', () => {
    const s = startGame(createInitialState(), 0);
    expect(applyMove(s, { from: 'e2', to: 'e5' }, 0)).toBeNull();
    expect(applyMove(s, { from: 'e7', to: 'e5' }, 0)).toBeNull(); // not Black's turn
  });

  it('requires a promotion piece for a promoting move', () => {
    const s = stateFromFen('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(applyMove(s, { from: 'a7', to: 'a8' }, 0)).toBeNull();
    expect(applyMove(s, { from: 'a7', to: 'a8', promotion: 'q' }, 0)).not.toBeNull();
  });
});

describe('piece ids follow their pieces', () => {
  it('through a normal move and a capture', () => {
    const s0 = startGame(createInitialState(), 0);
    const pawn = idAt(s0, 'e2')!;
    const blackPawn = idAt(s0, 'd7')!;
    const s = playSan(['e4', 'd5', 'exd5']);
    expect(s.pieces[pawn]!.square).toBe('d5');
    expect(s.pieces[blackPawn]).toBeUndefined();
    expect(Object.keys(s.pieces)).toHaveLength(31);
  });

  it('through castling, king and rook both', () => {
    const s0 = startGame(createInitialState(), 0);
    const king = idAt(s0, 'e1')!;
    const rook = idAt(s0, 'h1')!;
    const s = playSan(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']);
    expect(s.pieces[king]!.square).toBe('g1');
    expect(s.pieces[rook]!.square).toBe('f1');
    expect(s.castling.w).toEqual({ k: false, q: false });
    expect(s.castling.b).toEqual({ k: true, q: true });
  });

  it('through queenside castling', () => {
    const s = stateFromFen('r3k3/8/8/8/8/8/8/R3K3 b Qq - 0 1');
    const rook = idAt(s, 'a8')!;
    const out = applyMove(s, { from: 'e8', to: 'c8' }, 0)!;
    expect(out.state.pieces[rook]!.square).toBe('d8');
    expect(out.state.moveList.at(-1)!.text).toBe('O-O-O');
  });

  it('through en passant, removing the passed pawn', () => {
    const s0 = startGame(createInitialState(), 0);
    const white = idAt(s0, 'e2')!;
    const black = idAt(s0, 'd7')!;
    const s1 = playSan(['e4', 'a6', 'e5', 'd5']);
    expect(s1.epSquare).toBe('d6');
    const s = playSan(['exd6'], s1);
    expect(s.pieces[white]!.square).toBe('d6');
    expect(s.pieces[black]).toBeUndefined();
    expect(s.epSquare).toBeNull();
  });

  it('through promotion, keeping the id and changing the type', () => {
    const s = stateFromFen('1n5k/P7/8/8/8/8/8/K7 w - - 0 1');
    const pawn = idAt(s, 'a7')!;
    const knight = idAt(s, 'b8')!;
    const out = applyMove(s, { from: 'a7', to: 'b8', promotion: 'n' }, 0)!;
    expect(out.state.pieces[pawn]).toMatchObject({ type: 'n', square: 'b8' });
    expect(out.state.pieces[knight]).toBeUndefined();
    expect(out.state.moveList.at(-1)!.text).toBe('axb8=N');
  });
});

describe('castling rights', () => {
  it('are lost when the rook moves away and back', () => {
    const s = playSan(['h4', 'a5', 'Rh3', 'Ra6', 'Rh1', 'Ra8']);
    expect(s.castling.w).toEqual({ k: false, q: true });
    expect(s.castling.b).toEqual({ k: true, q: false });
  });

  it('are lost when a rook is captured on its home square', () => {
    const s = stateFromFen('r3k2r/8/8/8/8/8/6B1/R3K2R w KQkq - 0 1');
    const out = applyMove(s, { from: 'g2', to: 'a8' }, 0)!;
    expect(toFen(out.state).split(' ')[2]).toBe('KQk');
  });
});

describe('counters and bookkeeping', () => {
  it('updates halfmove clock, fullmove number and last action', () => {
    const s = playSan(['Nf3', 'Nf6', 'Ng1']);
    expect(s.halfmoveClock).toBe(3);
    expect(s.fullmoveNumber).toBe(2);
    expect(s.lastAction).toEqual(['f3', 'g1']);
    const s2 = playSan(['e5'], s);
    expect(s2.halfmoveClock).toBe(0);
  });

  it('records entries with move numbers and colors', () => {
    const s = playSan(['e4', 'e5', 'Qh5']);
    expect(s.moveList).toEqual([
      { moveNumber: 1, color: 'w', text: 'e4' },
      { moveNumber: 1, color: 'b', text: 'e5' },
      { moveNumber: 2, color: 'w', text: 'Qh5' },
    ]);
  });

  it('switches clocks to the side to move', () => {
    const s0 = startGame(createInitialState(), 1000);
    expect(s0.clocks.running).toBe('w');
    const s1 = applyMove(s0, { from: 'e2', to: 'e4' }, 6000)!.state;
    expect(s1.clocks.running).toBe('b');
    expect(s1.clocks.remaining.w).toBe(600_000 - 5000);
    expect(s1.clocks.remaining.b).toBe(600_000);
  });
});
