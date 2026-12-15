import { gsap } from 'gsap';
import { playMusic, stopMusic } from '../audio/music';
import type { EffectKind, PlayerView } from '../shared/view';
import type { Board } from './board';
import { htmlEl } from './dom';
import { sprite } from './sprites';

const FLAKES = 70;

/**
 * Ongoing effects around one player's board, driven by the view: snow and
 * the carol during the Truce, the Internationale during the Strike, the
 * outage dimming and notice during Lights Out.
 */
export class Effects {
  private snow: HTMLDivElement | null = null;
  private readonly notice: HTMLDivElement;
  private active = new Set<EffectKind>();
  private started = false;

  constructor(
    private readonly screen: HTMLElement,
    boardWrap: HTMLElement,
    private readonly board: Board,
    private readonly audio: boolean,
  ) {
    this.notice = htmlEl('div', 'outage-notice hidden', boardWrap);
    htmlEl('span', 'outage-bolt', this.notice, '⚡');
    htmlEl('span', '', this.notice, 'Power outage in your area. Estimated restoration: 1 turn.');
  }

  update(view: PlayerView): void {
    // Once the game is over, the snow and the music stop.
    const next = new Set(view.result ? [] : view.effects);
    const was = this.active;
    this.active = next;
    // An effect ending in the middle of the game gets its little send-off.
    if (this.started && was.has('strike') && !next.has('strike')) this.pizza();
    this.started = true;
    this.setSnow(next.has('truce'));
    this.screen.classList.toggle('outage', next.has('outage'));
    this.notice.classList.toggle('hidden', !next.has('outage'));
    this.music(next);
  }

  /** Start an effect early, while its event's cutscene plays. */
  begin(kind: EffectKind): void {
    this.active.add(kind);
    if (kind === 'truce') this.setSnow(true);
    this.music(this.active);
  }

  /** Stop all music and snow at once (the finale). */
  stopAll(): void {
    this.active = new Set();
    this.setSnow(false);
    if (this.audio) stopMusic();
  }

  destroy(): void {
    this.setSnow(false);
    if (this.audio) stopMusic();
  }

  private music(kinds: ReadonlySet<EffectKind>): void {
    if (!this.audio) return;
    if (kinds.has('strike')) playMusic('internationale');
    else if (kinds.has('truce')) playMusic('carol');
    else stopMusic();
  }

  private setSnow(on: boolean): void {
    if (on && !this.snow) {
      const snow = htmlEl('div', 'snow', document.body);
      for (let i = 0; i < FLAKES; i++) {
        const flake = htmlEl('span', 'flake', snow);
        const size = 3 + Math.random() * 5;
        flake.style.left = `${Math.random() * 100}%`;
        flake.style.width = flake.style.height = `${size}px`;
        flake.style.opacity = String(0.5 + Math.random() * 0.5);
        flake.style.animationDuration = `${6 + Math.random() * 8}s, ${2 + Math.random() * 3}s`;
        flake.style.animationDelay = `${-Math.random() * 14}s, ${-Math.random() * 3}s`;
      }
      this.snow = snow;
      gsap.fromTo(snow, { opacity: 0 }, { opacity: 1, duration: 1.5 });
    } else if (!on && this.snow) {
      const snow = this.snow;
      this.snow = null;
      gsap.to(snow, { opacity: 0, duration: 2, onComplete: () => snow.remove() });
    }
  }

  /** The strike is over: a pizza box slides onto the board. */
  private pizza(): void {
    const box = sprite(this.board.fx, 'pizza-box', { width: 220, height: 180, fill: '#d9a441', label: 'PIZZA', textColor: '#5a2d0c' });
    gsap.set(box, { x: -160, y: 355 });
    gsap
      .timeline({ onComplete: () => box.remove() })
      .to(box, { x: 345, duration: 1.1, ease: 'power2.out' })
      .to(box, { opacity: 0, duration: 0.8 }, '+=2.5');
  }
}
