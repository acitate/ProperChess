import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { after } from '../stage';
import type { Stage } from '../stage';

/** The mustache and glasses fall off and the pawn turns Black; then it makes its move. */
export function spyReveal(stage: Stage, p: CutsceneParamsMap['spyReveal']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const body = stage.board.pieceBody(p.pieceId);
  if (!body) return tl.to({}, { duration: 1 });
  const disguise = body.querySelector(':scope > .look, :scope > .badge');
  if (disguise) {
    tl.to(disguise, { y: 70, rotation: 35, transformOrigin: '50% 50%', duration: 0.9, ease: 'power2.in' }, 0.3);
    tl.to(disguise, { opacity: 0, duration: 0.3 }, 1.0);
  }
  tl.call(() => {
    const now = after(stage, p.pieceId);
    if (now) stage.board.restyle(p.pieceId, now);
  }, [], 1.4);
  tl.fromTo(body, { scale: 1.15 }, { scale: 1, transformOrigin: '50% 50%', duration: 0.4 }, 1.4);
  tl.to({}, { duration: 0.4 });
  return tl;
}
