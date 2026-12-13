import type { MoveEntry } from './types';

export interface MoveRow {
  moveNumber: number;
  white: string | null;
  black: string | null;
}

/** Group entries into the two-column rows of a move list. */
export function toRows(entries: readonly MoveEntry[]): MoveRow[] {
  const rows: MoveRow[] = [];
  for (const e of entries) {
    let row = rows[rows.length - 1];
    if (!row || row.moveNumber !== e.moveNumber || (e.color === 'w' && row.white !== null)) {
      row = { moveNumber: e.moveNumber, white: null, black: null };
      rows.push(row);
    }
    if (e.color === 'w') row.white = e.text;
    else row.black = e.text;
  }
  return rows;
}
