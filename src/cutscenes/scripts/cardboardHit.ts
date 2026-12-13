import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import type { Stage } from '../stage';

/** The captured "king" was a cutout: it falls flat, then disappears with the pawn. */
export function cardboardHit(stage: Stage, p: CutsceneParamsMap['cardboardHit']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const el = stage.board.pieceEl(p.pieceId);
  const body = stage.board.pieceBody(p.pieceId);
  if (!el || !body) return tl.to({}, { duration: 1 });
  el.parentNode?.appendChild(el);
  tl.to(body, { scaleY: 0.12, skewX: -25, transformOrigin: '50% 95%', duration: 0.7, ease: 'power3.in' }, 0.2);
  tl.to(body, { y: 6, duration: 0.15, yoyo: true, repeat: 1 }, 0.9);
  tl.to(body, { opacity: 0, duration: 0.5 }, 1.4);
  return tl;
}
