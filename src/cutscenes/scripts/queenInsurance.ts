import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import { SQ } from '../../ui/board';
import { svgEl } from '../../ui/dom';
import { pieceUrl } from '../../ui/pieces';
import { sprite } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';

const VAN_W = 170;

/** A delivery van drops a box on d8 and drives off; the queen climbs out. */
export function queenInsurance(stage: Stage, p: CutsceneParamsMap['queenInsurance']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const fx = stage.board.fx;
  const { x, y, cx, cy } = center(stage, p.square);

  const van = sprite(fx, 'van', { width: VAN_W, height: 70, fill: '#e8e3d6', label: 'DELIVERY', textColor: '#333' });
  gsap.set(van, { x: -VAN_W - 120, y: cy - 35 });
  tl.call(() => playSfx('engine'), [], 0);
  tl.to(van, { x: cx - VAN_W - 10, duration: 1.6, ease: 'power2.out' }, 0);

  const box = sprite(fx, 'box', { width: 64, height: 56, fill: '#b08350', label: 'BOX' });
  gsap.set(box, { x: cx - 32, y: cy - 60, opacity: 0 });
  tl.to(box, { opacity: 1, duration: 0.1 }, 1.7);
  tl.to(box, { y: cy - 22, duration: 0.45, ease: 'bounce.out' }, 1.7);
  tl.to(van, { x: 1000, duration: 1.4, ease: 'power2.in' }, 2.4);

  const queen = svgEl('image', { href: pieceUrl('b', 'q'), width: SQ, height: SQ, opacity: 0 }, fx);
  gsap.set(queen, { x, y: y + 30 });
  tl.to(queen, { opacity: 1, y, duration: 0.9, ease: 'back.out(2)' }, 3.2);
  tl.to(box, { opacity: 0, duration: 0.5 }, 3.6);
  tl.to({}, { duration: 0.4 });
  return tl;
}
