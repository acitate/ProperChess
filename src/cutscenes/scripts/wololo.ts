import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { svgEl } from '../../ui/dom';
import { pieceUrl } from '../../ui/pieces';
import { center } from '../stage';
import type { Stage } from '../stage';

/** The bishop raises its arms and chants; the pawn flickers White/Black three times, then stays Black. */
export function wololo(stage: Stage, p: CutsceneParamsMap['wololo']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const bishop = stage.board.pieceBody(p.bishopId);
  const pawn = stage.board.pieceBody(p.pawnId);
  const b = center(stage, p.bishop);
  const w = center(stage, p.pawn);

  if (bishop) {
    tl.to(bishop, { y: -14, scale: 1.08, transformOrigin: '50% 100%', duration: 0.5 }, 0.2);
    tl.to(bishop, { rotation: 8, transformOrigin: '50% 100%', duration: 0.25, repeat: 9, yoyo: true, ease: 'sine.inOut' }, 0.7);
  }
  const beam = svgEl(
    'line',
    { x1: b.cx, y1: b.cy - 20, x2: w.cx, y2: w.cy, stroke: '#ffe680', 'stroke-width': 6, 'stroke-dasharray': '10 10', opacity: 0 },
    stage.board.fx,
  );
  tl.to(beam, { opacity: 0.8, duration: 0.3 }, 0.7);
  tl.to(beam, { attr: { 'stroke-dashoffset': -120 }, duration: 2.5, ease: 'none' }, 0.7);

  const img = pawn?.querySelector(':scope > image');
  if (img) {
    let t = 1.2;
    for (let i = 0; i < 3; i++) {
      tl.call(() => img.setAttribute('href', pieceUrl('b', 'p')), [], t);
      tl.call(() => img.setAttribute('href', pieceUrl('w', 'p')), [], t + 0.3);
      t += 0.6;
    }
    tl.call(() => img.setAttribute('href', pieceUrl('b', 'p')), [], t);
  }
  tl.to(beam, { opacity: 0, duration: 0.4 }, 3.2);
  if (bishop) tl.to(bishop, { y: 0, scale: 1, rotation: 0, duration: 0.4 }, 3.3);
  return tl;
}
