import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { toFen } from '../../src/engine/fen';
import {
  START_FEN,
  cloneState,
  createInitialState,
  deserializeState,
  serializeState,
  stateFromFen,
} from '../../src/engine/state';
import { idAt } from '../helpers';

const FENS = [
  START_FEN,
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
  'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 2',
  '4k3/8/8/8/8/8/8/4K3 b - - 37 88',
];

describe('state', () => {
  it.each(FENS)('round-trips FEN %s', (fen) => {
    const s = stateFromFen(fen);
    expect(toFen(s)).toBe(fen);
    expect(() => new Chess(toFen(s))).not.toThrow();
  });

  it('gives every starting piece a unique opaque id', () => {
    const s = createInitialState();
    const ids = Object.keys(s.pieces);
    expect(ids).toHaveLength(32);
    expect(new Set(ids).size).toBe(32);
    for (const id of ids) expect(id).toMatch(/^p\d+$/);
    expect(s.nextPieceId).toBe(33);
  });

  it('records Black’s starting queen as the original queen', () => {
    const s = createInitialState();
    expect(s.originalQueen).toBe(idAt(s, 'd8'));
  });

  it('starts with default settings and 10-minute clocks', () => {
    const s = createInitialState();
    expect(s.settings.finaleThreshold).toBe(3);
    expect(s.clocks.remaining).toEqual({ w: 600_000, b: 600_000 });
    expect(s.result).toBeNull();
  });

  it('serializes and clones without sharing objects', () => {
    const s = createInitialState();
    const copy = deserializeState(serializeState(s));
    expect(copy).toEqual(s);
    const c = cloneState(s);
    c.pieces[Object.keys(c.pieces)[0]!]!.square = 'e4';
    expect(s.pieces[Object.keys(s.pieces)[0]!]!.square).not.toBe('e4');
  });

  it('rejects malformed FEN', () => {
    expect(() => stateFromFen('8/8/8 w - - 0 1')).toThrow();
    expect(() => stateFromFen('9/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
  });
});
