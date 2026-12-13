import type { Color, PromotionType } from '../shared/types';
import { htmlEl } from './dom';
import { pieceUrl } from './pieces';

const CHOICES: PromotionType[] = ['q', 'n', 'r', 'b'];

/**
 * Show the chess.com-style promotion column over the target file and resolve
 * with the chosen piece, or null if the player clicks away.
 *
 * `column` is the on-screen column (0 = left) and `fromTop` says whether the
 * promotion square is on the top edge of the board as the player sees it.
 */
export function pickPromotion(
  host: HTMLElement,
  color: Color,
  column: number,
  fromTop: boolean,
): Promise<PromotionType | null> {
  return new Promise((resolve) => {
    const backdrop = htmlEl('div', 'promo-backdrop', host);
    const panel = htmlEl('div', `promo-panel ${fromTop ? 'top' : 'bottom'}`, backdrop);
    panel.style.left = `${column * 12.5}%`;

    const done = (choice: PromotionType | null) => {
      backdrop.remove();
      resolve(choice);
    };

    const order = fromTop ? CHOICES : [...CHOICES].reverse();
    const cancel = htmlEl('button', 'promo-cancel', undefined, '×');
    cancel.title = 'Cancel';
    cancel.addEventListener('click', (e) => {
      e.stopPropagation();
      done(null);
    });
    if (!fromTop) panel.appendChild(cancel);
    for (const t of order) {
      const btn = htmlEl('button', 'promo-choice', panel);
      btn.style.backgroundImage = `url("${pieceUrl(color, t)}")`;
      btn.setAttribute('aria-label', { q: 'Queen', n: 'Knight', r: 'Rook', b: 'Bishop' }[t]);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        done(t);
      });
    }
    if (fromTop) panel.appendChild(cancel);
    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === backdrop) done(null);
    });
  });
}
