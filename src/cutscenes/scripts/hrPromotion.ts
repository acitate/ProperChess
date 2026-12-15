import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import { svgEl } from '../../ui/dom';
import { pieceUrl } from '../../ui/pieces';
import { sprite } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';

/** An HR officer walks up, a stamp slams down, and the pawn is a queen. */
export function hrPromotion(stage: Stage, p: CutsceneParamsMap['hrPromotion']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const fx = stage.board.fx;
  const { x, cx, cy } = center(stage, p.square);

  const officer = sprite(fx, 'hr-officer', { width: 92, height: 164, fill: '#3d6fb5', label: 'HR' });
  const standX = x - 48;
  gsap.set(officer, { x: -120, y: cy - 60 });
  tl.to(officer, { x: standX, duration: 1.8, ease: 'none' }, 0);
  tl.to(officer, { y: cy - 58, duration: 0.15, repeat: 11, yoyo: true, ease: 'sine.inOut' }, 0);

  const stamp = sprite(fx, 'stamp', { width: 116, height: 80, fill: '#9c2f2f', label: 'STAMP' });
  gsap.set(stamp, { x: cx - 49, y: cy - 190, opacity: 0 });
  tl.to(stamp, { opacity: 1, duration: 0.2 }, 2);
  tl.to(stamp, { y: cy - 100, duration: 0.5, ease: 'power1.out' }, 2);
  const slamAt = 2.9;
  tl.to(stamp, { y: cy - 20, duration: 0.18, ease: 'power4.in' }, slamAt - 0.18);
  tl.call(() => playSfx('stamp'), [], slamAt);
  // const flash = svgEl('circle', { cx, cy, r: 60, fill: '#ffffff', opacity: 0 }, fx);
  // tl.fromTo(flash, { opacity: 0.9 }, { opacity: 0, duration: 0.5 }, slamAt);
  tl.call(
    () => stage.board.pieceBody(p.pieceId)?.querySelector(':scope > image')?.setAttribute('href', pieceUrl('b', 'q')),
    [],
    slamAt,
  );
  tl.fromTo(stage.board.el, { y: -4 }, { y: 4, duration: 0.04, repeat: 3, yoyo: true, clearProps: 'y' }, slamAt);
  tl.to(stamp, { y: cy - 200, opacity: 0, duration: 0.6, ease: 'power2.in' }, slamAt + 0.4);
  tl.to(officer, { x: -120, duration: 1.6, ease: 'none' }, slamAt + 0.6);
  return tl;
}
