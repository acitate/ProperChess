import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { after, center } from '../stage';
import type { Stage } from '../stage';
import { hop, nearestEdge } from './walk';

/** The pawn tiptoes off the board, then tiptoes in on its new square in disguise. */
export function spySoldier(stage: Stage, p: CutsceneParamsMap['spySoldier']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const el = stage.board.pieceEl(p.pieceId);
  const body = stage.board.pieceBody(p.pieceId);
  if (!el || !body) return tl.to({}, { duration: 1 });
  const from = center(stage, p.from);
  const to = center(stage, p.to);
  el.parentNode?.appendChild(el);

  const outX = nearestEdge(from.x);
  tl.to(el, { x: outX, duration: 1.6, ease: 'none' }, 0.2);
  hop(tl, body, 0.2, 1.6, 6, 0.12);
  const inX = nearestEdge(to.x);
  tl.set(el, { x: inX, y: to.y }, 2.3);
  // Back on stage in the new outfit (as this viewer will see it from now on).
  tl.call(() => {
    const look = after(stage, p.pieceId);
    if (look) stage.board.restyle(p.pieceId, look);
  }, [], 2.3);
  tl.to(el, { x: to.x, duration: 1.8, ease: 'none' }, 2.4);
  hop(tl, body, 2.4, 1.8, 6, 0.12);
  tl.to({}, { duration: 0.4 });
  return tl;
}
