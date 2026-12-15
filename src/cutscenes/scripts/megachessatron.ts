import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import { drawMech } from '../../ui/pieceDecor';
import { svgEl } from '../../ui/dom';
import { SQ } from '../../ui/board';
import { playExplosion } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';

/**
 * The three pawns slide to the anchor and stack up with heavy mechanical
 * sounds. A shadow grows over them, and the 2×2 Megachessatron drops from
 * above the window onto the stack: an explosion, dust and a screen shake.
 */
export function megachessatron(stage: Stage, p: CutsceneParamsMap['megachessatron']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const board = stage.board;
  const a = center(stage, p.anchor);
  const anchor = board.pieceEl(p.anchorId);
  if (anchor) anchor.parentNode?.appendChild(anchor);

  p.parts.forEach((part, i) => {
    const el = board.pieceEl(part.pieceId);
    if (!el) return;
    el.parentNode?.appendChild(el);
    const at = 0.3 + i * 0.9;
    tl.to(el, { x: a.x, y: a.y - 22 * (i + 1), duration: 0.8, ease: 'power2.inOut' }, at);
    tl.call(() => playSfx('clank'), [], at + 0.8);
    tl.fromTo(board.el, { x: -3 }, { x: 3, duration: 0.04, repeat: 3, yoyo: true, clearProps: 'x' }, at + 0.8);
  });

  // The shadow of something big, growing over the stack as it falls, at
  // the foot of where the mech will stand. It stays behind the mech.
  const fallAt = 0.3 + p.parts.length * 0.9 + 0.3;
  const FALL = 0.75;
  const landAt = fallAt + FALL;
  const shadow = svgEl('ellipse', { cx: a.cx, cy: a.y + 135, rx: 95, ry: 26, fill: '#000' }, board.fx);
  board.fx.insertBefore(shadow, board.fx.firstChild);
  gsap.set(shadow, { opacity: 0, scale: 0.15, transformOrigin: '50% 50%' });
  tl.to(shadow, { opacity: 0.45, scale: 1, duration: FALL + 0.5, ease: 'power2.in' }, landAt - FALL - 0.5);

  // The mech starts above the top of the window (the board does not clip).
  const mech = svgEl('g', {}, board.fx);
  drawMech(mech);
  const { rect, unitsPerPx } = board.screenMetrics();
  const startY = -(Math.max(0, rect.top) * unitsPerPx) - 200 - 60;
  gsap.set(mech, { x: a.x, y: startY, transformOrigin: '50% 100%' });
  tl.to(mech, { y: a.y, duration: FALL, ease: 'power3.in' }, fallAt);

  // Impact.
  const stack = [anchor, ...p.parts.map((x) => board.pieceEl(x.pieceId))].filter((x) => x !== undefined);
  tl.set(stack, { opacity: 0 }, landAt);
  tl.call(() => playSfx('explosion'), [], landAt);
  tl.call(() => playSfx('clank'), [], landAt + 0.1);
  tl.to(mech, { scaleY: 0.86, scaleX: 1.08, duration: 0.08, ease: 'power2.out' }, landAt);
  tl.to(mech, { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' }, landAt + 0.08);
  tl.to(shadow, { opacity: 0, duration: 0.3 }, landAt + 0.2);
  dust(board.fx, tl, a.cx, a.y + 140, landAt);
  playExplosion(tl, board.fx, a.cx, a.y + 120, 7 * SQ, landAt);
  const screen = (board.el.closest('.game') as HTMLElement | null) ?? board.el;
  shake(tl, screen, landAt);

  tl.to({}, { duration: 0.6 });
  // The real piece (with the mech look) is shown by the next view.
  stage.afterVisual(() => {
    if (anchor) gsap.set(anchor, { opacity: 1 });
    gsap.set(screen, { clearProps: 'transform' });
  });
  return tl;
}

/** Puffs of dust thrown out to both sides of the landing. */
function dust(fx: SVGGElement, tl: gsap.core.Timeline, cx: number, cy: number, at: number): void {
  for (let i = 0; i < 10; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    const r = 10 + Math.random() * 12;
    const puff = svgEl('circle', { cx, cy, r, fill: '#cbbfa8' }, fx);
    gsap.set(puff, { opacity: 0, transformOrigin: '50% 50%' });
    tl.set(puff, { opacity: 0.85 }, at);
    tl.to(
      puff,
      {
        x: dir * (60 + Math.random() * 110),
        y: -(Math.random() * 45),
        scale: 1.8 + Math.random(),
        opacity: 0,
        duration: 0.7 + Math.random() * 0.4,
        ease: 'power2.out',
      },
      at,
    );
  }
}

/** A short, decaying screen shake of the whole game screen. */
function shake(tl: gsap.core.Timeline, el: HTMLElement, at: number): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const strength = reduced ? 3 : 14;
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const k = strength * (1 - i / steps);
    tl.to(el, { x: (Math.random() * 2 - 1) * k, y: (Math.random() * 2 - 1) * k, duration: 0.045, ease: 'none' }, at + i * 0.045);
  }
  tl.to(el, { x: 0, y: 0, duration: 0.05, clearProps: 'transform' }, at + steps * 0.045);
}
