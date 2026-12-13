import { FILES, RANKS } from '../shared/types';
import type { Square } from '../shared/types';
import type { GameState } from './state';

/** Piece placement field of the FEN. */
export function placementOf(s: GameState): string {
  const board = new Map<Square, string>();
  for (const id in s.pieces) {
    const p = s.pieces[id]!;
    board.set(p.square, p.color === 'w' ? p.type.toUpperCase() : p.type);
  }
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (const f of FILES) {
      const ch = board.get(`${f}${RANKS[r]}` as Square);
      if (ch) {
        if (empty) row += String(empty);
        empty = 0;
        row += ch;
      } else {
        empty += 1;
      }
    }
    if (empty) row += String(empty);
    rows.push(row);
  }
  return rows.join('/');
}

export function castlingOf(s: GameState): string {
  const c =
    (s.castling.w.k ? 'K' : '') +
    (s.castling.w.q ? 'Q' : '') +
    (s.castling.b.k ? 'k' : '') +
    (s.castling.b.q ? 'q' : '');
  return c || '-';
}

/** Full FEN derived from the state. */
export function toFen(s: GameState): string {
  return [
    placementOf(s),
    s.turn,
    castlingOf(s),
    s.epSquare ?? '-',
    String(s.halfmoveClock),
    String(s.fullmoveNumber),
  ].join(' ');
}
