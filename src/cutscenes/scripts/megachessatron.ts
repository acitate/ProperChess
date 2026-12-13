import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import { drawMech } from '../../ui/pieceDecor';
import { svgEl } from '../../ui/dom';
import { center } from '../stage';
import type { Stage } from '../stage';

/**
 * The three pawns slide to the anchor, stack up and lock together with heavy
 * mechanical sounds; the 2×2 Megachessatron rises from the stack.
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

  const lockAt = 0.3 + p.parts.length * 0.9 + 0.4;
  const flash = svgEl('circle', { cx: a.cx, cy: a.cy - 30, r: 90, fill: '#fff', opacity: 0 }, board.fx);
  tl.fromTo(flash, { opacity: 0.95 }, { opacity: 0, duration: 0.7 }, lockAt);
  // Hide the stack; the mech takes its place.
  const stack = [anchor, ...p.parts.map((x) => board.pieceEl(x.pieceId))].filter((x) => x !== undefined);
  tl.set(stack, { opacity: 0 }, lockAt);
  const mech = svgEl('g', {}, board.fx);
  drawMech(mech);
  gsap.set(mech, { x: a.x, y: a.y, scale: 0.2, transformOrigin: '50% 100%', opacity: 0 });
  tl.to(mech, { opacity: 1, scale: 1, duration: 1.1, ease: 'back.out(1.4)' }, lockAt);
  tl.call(() => playSfx('clank'), [], lockAt + 0.9);
  tl.to({}, { duration: 0.6 });
  // The real piece (with the mech look) is shown by the next view.
  stage.afterVisual(() => {
    if (anchor) gsap.set(anchor, { opacity: 1 });
  });
  return tl;
}
