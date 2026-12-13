import type { Color, GameResult } from '../shared/types';
import type { PlayerInfo } from '../shared/view';
import { htmlEl } from './dom';

const REASON_TEXT: Record<GameResult['reason'], string> = {
  checkmate: 'by checkmate',
  stalemate: 'by stalemate',
  repetition: 'by repetition',
  'fifty-move': 'by 50-move rule',
  insufficient: 'by insufficient material',
  resignation: 'by resignation',
  urination: 'by urination',
};

const COLOR_NAME: Record<Color, string> = { w: 'White', b: 'Black' };

/** Rating change shown in the modal: a small made-up swing, or ±400 for the finale. */
function ratingDelta(result: GameResult, color: Color): number {
  if (result.winner === null) return 0;
  const swing = result.reason === 'urination' ? 400 : 8;
  return result.winner === color ? swing : -swing;
}

export function resultTitle(result: GameResult): string {
  return result.winner ? `${COLOR_NAME[result.winner]} Won` : 'Draw';
}

/** chess.com-style end-of-game modal. */
export class ResultModal {
  readonly el: HTMLDivElement;
  private readonly card: HTMLDivElement;

  constructor() {
    this.el = htmlEl('div', 'result-backdrop hidden');
    this.card = htmlEl('div', 'result-card', this.el);
    this.el.addEventListener('pointerdown', (e) => {
      if (e.target === this.el) this.hide();
    });
  }

  show(result: GameResult, you: Color, players: Record<Color, PlayerInfo>): void {
    this.card.replaceChildren();
    const header = htmlEl('div', 'result-header', this.card);
    const close = htmlEl('button', 'result-close', header, '×');
    close.title = 'Close';
    close.addEventListener('click', () => this.hide());
    const won = result.winner === you;
    htmlEl('div', `result-title ${result.winner === null ? '' : won ? 'won' : 'lost'}`, header, resultTitle(result));
    htmlEl('div', 'result-subtitle', header, REASON_TEXT[result.reason]);

    const body = htmlEl('div', 'result-players', this.card);
    for (const c of ['w', 'b'] as const) {
      const p = htmlEl('div', 'result-player', body);
      htmlEl('div', `avatar avatar-${c}${result.winner === c ? ' winner' : ''}`, p);
      htmlEl('div', 'result-name', p, players[c].label);
      const d = ratingDelta(result, c);
      htmlEl('div', 'result-rating', p, `${players[c].rating + d}`);
      htmlEl('div', `result-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`, p, d > 0 ? `+${d}` : `${d}`);
      if (c === 'w') htmlEl('div', 'result-vs', body, 'vs');
    }
    if (result.reason === 'urination') {
      const actions = htmlEl('div', 'result-actions', this.card);
      const rematch = htmlEl('button', 'btn result-rematch', actions, 'The board is wet');
      rematch.disabled = true;
      rematch.title = 'Rematch';
    }
    this.el.classList.remove('hidden');
  }

  hide(): void {
    this.el.classList.add('hidden');
  }
}
