import { gsap } from 'gsap';
import { htmlEl } from './dom';
import { pieceUrl } from './pieces';

/**
 * The Sect area on the board's left edge: after the Bishop Schism, the
 * bishop who left stands there for the rest of the game holding a sign.
 */
export class SectArea {
  readonly el: HTMLDivElement;
  private shown = false;

  constructor() {
    this.el = htmlEl('div', 'sect-area hidden');
    const sign = htmlEl('div', 'sect-sign', this.el);
    htmlEl('span', '', sign, 'THE TRUE DIAGONAL');
    const img = htmlEl('img', 'sect-bishop', this.el);
    img.src = pieceUrl('b', 'b');
    img.alt = '';
    htmlEl('div', 'sect-label', this.el, 'Sect');
  }

  update(sect: 'light' | 'dark' | null): void {
    const show = sect !== null;
    if (show === this.shown) return;
    this.shown = show;
    this.el.classList.toggle('hidden', !show);
    if (show) gsap.fromTo(this.el, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.6 });
  }
}
