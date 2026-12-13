import { toRows } from '../shared/moveRows';
import type { GameResult, MoveEntry } from '../shared/types';
import { htmlEl } from './dom';

/** Two-column move list with the latest entry highlighted. */
export class MoveList {
  readonly el: HTMLDivElement;
  private readonly body: HTMLDivElement;
  private count = -1;

  constructor() {
    this.el = htmlEl('div', 'move-list');
    this.body = htmlEl('div', 'move-list-body', this.el);
  }

  render(entries: readonly MoveEntry[], result: GameResult | null = null): void {
    const key = entries.length * 2 + (result ? 1 : 0);
    if (key === this.count) return;
    this.count = key;
    this.body.replaceChildren();

    const rows = toRows(entries);
    const last = entries[entries.length - 1];
    rows.forEach((r, i) => {
      const row = htmlEl('div', `move-row${i % 2 ? ' alt' : ''}`, this.body);
      htmlEl('span', 'move-number', row, `${r.moveNumber}.`);
      const white = htmlEl('span', 'move white', row, r.white ?? (r.black !== null ? '…' : ''));
      const black = htmlEl('span', 'move black', row, r.black ?? '');
      if (i === rows.length - 1 && last) (last.color === 'w' ? white : black).classList.add('current');
    });
    if (result) htmlEl('div', 'move-result', this.body, scoreText(result));
    this.el.scrollTop = this.el.scrollHeight;
  }
}

/** The result as written after the moves: 1-0, 0-1 or ½-½. */
export function scoreText(result: GameResult): string {
  return result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '\u00bd-\u00bd';
}
