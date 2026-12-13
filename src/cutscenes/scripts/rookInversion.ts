import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import type { Stage } from '../stage';

/** The rook lifts, spins slowly and lands upside down. */
export function rookInversion(stage: Stage, p: CutsceneParamsMap['rookInversion']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const el = stage.board.pieceEl(p.pieceId);
  const body = stage.board.pieceBody(p.pieceId);
  if (!el || !body) return tl;
  el.parentNode?.appendChild(el); // above its neighbours while it spins
  gsap.set(body, { transformOrigin: '50% 50%' });
  tl.to(body, { y: -32, scale: 1.12, duration: 0.6, ease: 'power2.out' })
    .to(body, { rotation: '+=180', duration: 2, ease: 'sine.inOut' })
    .to(body, { y: 0, scale: 1, duration: 0.5, ease: 'bounce.out' });
  return tl;
}
