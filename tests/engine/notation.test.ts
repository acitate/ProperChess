import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { formatEntry } from '../../src/engine/notation';
import { toRows } from '../../src/shared/moveRows';
import { playSan } from '../helpers';

const GAMES: Record<string, string> = {
  'Opera Game (Morphy, 1858)':
    'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
  'Immortal Game (Anderssen, 1851)':
    'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
  'Underpromotion and en passant':
    'e4 d5 e5 f5 exf6 g6 fxe7 Bg7 exd8=N Kxd8 d4 Nc6',
};

describe('notation', () => {
  it.each(Object.entries(GAMES))('matches chess.js SAN for the %s', (_, pgn) => {
    const sans = pgn.split(' ');
    const s = playSan(sans);
    const chess = new Chess();
    for (const san of sans) chess.move(san);
    expect(s.moveList.map((e) => e.text)).toEqual(chess.history());
  });

  it('formats entries and rows', () => {
    const s = playSan(['e4', 'e5', 'Nf3']);
    expect(s.moveList.map(formatEntry)).toEqual(['1. e4', '1... e5', '2. Nf3']);
    expect(toRows(s.moveList)).toEqual([
      { moveNumber: 1, white: 'e4', black: 'e5' },
      { moveNumber: 2, white: 'Nf3', black: null },
    ]);
  });

  it('starts a row with Black when the list starts on Black’s move', () => {
    expect(toRows([{ moveNumber: 7, color: 'b', text: 'Nf6' }])).toEqual([
      { moveNumber: 7, white: null, black: 'Nf6' },
    ]);
  });
});
