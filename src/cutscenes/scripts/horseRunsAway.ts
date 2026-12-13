import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { SQ } from '../../ui/board';
import { svgEl } from '../../ui/dom';
import { pieceUrl } from '../../ui/pieces';
import { decorate } from '../../ui/pieceDecor';
import { sprite } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';
import { hop, nearestEdge } from './walk';

/** A mouse runs onto the square, the horse rears, throws its rider and gallops off. */
export function horseRunsAway(stage: Stage, p: CutsceneParamsMap['horseRunsAway']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const fx = stage.board.fx;
  const { x, y, cx, cy } = center(stage, p.square);
  const edge = nearestEdge(x);

  const mouse = sprite(fx, 'mouse', { width: 34, height: 20, fill: '#9a9a9a', label: '', round: true });
  gsap.set(mouse, { x: edge, y: cy + 22 });
  tl.to(mouse, { x: cx - 17 + (edge < 0 ? -30 : 30), duration: 1.1, ease: 'power1.out' }, 0.2);

  const el = stage.board.pieceEl(p.pieceId);
  const body = stage.board.pieceBody(p.pieceId);
  if (el && body) {
    el.parentNode?.appendChild(el);
    tl.to(body, { rotation: edge < 0 ? 25 : -25, transformOrigin: '50% 95%', duration: 0.25, yoyo: true, repeat: 3 }, 1.3);
    // The rider stays on the square: a pawn with a sword.
    const rider = svgEl('g', { opacity: 0 }, fx);
    svgEl('image', { href: pieceUrl('w', 'p'), width: SQ, height: SQ }, rider);
    decorate(rider, { look: 'sword', badge: null });
    gsap.set(rider, { x, y: y - 40 });
    tl.to(rider, { opacity: 1, y, duration: 0.5, ease: 'bounce.out' }, 2.3);
    const away = edge < 0 ? 1000 : -200;
    tl.to(el, { x: away, duration: 1.4, ease: 'power1.in' }, 2.4);
    hop(tl, body, 2.4, 1.4, 14, 0.1);
    stage.afterVisual(() => rider.remove());
  }
  tl.to(mouse, { x: edge, duration: 0.9, ease: 'power1.in' }, 2.6);
  tl.to({}, { duration: 0.3 });
  return tl;
}
