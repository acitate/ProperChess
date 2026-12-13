import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { SQ } from '../../ui/board';
import { svgEl } from '../../ui/dom';
import { pieceUrl } from '../../ui/pieces';
import { after, center } from '../stage';
import type { Stage } from '../stage';

/** A flat cutout king slides up from behind the pawn and covers it. */
export function cardboardKing(stage: Stage, p: CutsceneParamsMap['cardboardKing']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const { x, y } = center(stage, p.square);
  const cutout = svgEl('g', {}, stage.board.fx);
  svgEl('rect', { x: 14, y: 6, width: 72, height: 90, rx: 4, fill: '#c89b62', stroke: '#7a5530', 'stroke-width': 3 }, cutout);
  svgEl('image', { href: pieceUrl('b', 'k'), width: SQ, height: SQ }, cutout);
  gsap.set(cutout, { x, y: y + 70, opacity: 0 });
  tl.to(cutout, { opacity: 1, duration: 0.3 }, 0.3);
  tl.to(cutout, { y, duration: 1.2, ease: 'back.out(1.6)' }, 0.3);
  tl.call(() => {
    const now = after(stage, p.pieceId);
    if (now) stage.board.restyle(p.pieceId, now);
  }, [], 1.6);
  tl.to(cutout, { opacity: 0, duration: 0.4 }, 1.7);
  tl.to({}, { duration: 0.3 });
  return tl;
}
