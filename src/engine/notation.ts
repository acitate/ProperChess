import type { Color, MoveEntry } from '../shared/types';

/** chess.js SAN without its check/mate suffix; the engine adds its own (see rules.ts). */
export function stripSuffix(san: string): string {
  return san.replace(/[+#]+$/, '');
}

export function withSuffix(san: string, check: boolean, mate: boolean): string {
  return san + (mate ? '#' : check ? '+' : '');
}

export function entry(moveNumber: number, color: Color, text: string): MoveEntry {
  return { moveNumber, color, text };
}

/** Text of one entry as it is written in a list, e.g. "14. e4" or "14... Nf6". */
export function formatEntry(e: MoveEntry): string {
  return `${e.moveNumber}${e.color === 'w' ? '.' : '...'} ${e.text}`;
}
