import type { Color, PieceType } from '../shared/types';
import type { PlayerInfo } from '../shared/view';
import { htmlEl } from './dom';
import { pieceUrl } from './pieces';

/** Name, rating, captured pieces and clock for one side, like chess.com. */
export class PlayerCard {
  readonly el: HTMLDivElement;
  private readonly name: HTMLSpanElement;
  private readonly rating: HTMLSpanElement;
  private readonly captured: HTMLDivElement;
  private readonly clock: HTMLDivElement;
  private capturedKey = '';

  constructor(private readonly color: Color) {
    this.el = htmlEl('div', 'player-card');
    const avatar = htmlEl('div', `avatar avatar-${color}`, this.el);
    avatar.setAttribute('aria-hidden', 'true');
    const info = htmlEl('div', 'player-info', this.el);
    const line = htmlEl('div', 'player-line', info);
    this.name = htmlEl('span', 'player-name', line);
    this.rating = htmlEl('span', 'player-rating', line);
    this.captured = htmlEl('div', 'captured', info);
    this.clock = htmlEl('div', 'clock', this.el);
  }

  setInfo(info: PlayerInfo): void {
    this.name.textContent = info.label;
    this.rating.textContent = `(${info.rating})`;
  }

  /** `taken` are the opponent's pieces this side has captured; `lead` is the material lead, if any. */
  setCaptured(taken: readonly PieceType[], lead: number): void {
    const key = `${taken.join('')}|${lead}`;
    if (key === this.capturedKey) return;
    this.capturedKey = key;
    this.captured.replaceChildren();
    const opp: Color = this.color === 'w' ? 'b' : 'w';
    let group: HTMLSpanElement | null = null;
    let last: PieceType | null = null;
    for (const t of taken) {
      if (t !== last) group = htmlEl('span', 'captured-group', this.captured);
      last = t;
      const img = htmlEl('img', 'captured-piece', group!);
      img.src = pieceUrl(opp, t);
      img.alt = '';
    }
    if (lead > 0) htmlEl('span', 'material-lead', this.captured, `+${lead}`);
  }

  setClock(ms: number, running: boolean): void {
    this.clock.textContent = formatClock(ms);
    this.clock.classList.toggle('running', running);
    this.clock.classList.toggle('low', ms < 20_000);
  }
}

/** m:ss, or s.t (tenths) under 20 seconds, as chess.com shows it. */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 20_000) {
    const tenths = Math.floor(clamped / 100);
    return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')}.${tenths % 10}`;
  }
  const total = Math.ceil(clamped / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
