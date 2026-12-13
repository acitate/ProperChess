import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import { SQ } from '../../ui/board';
import { svgEl } from '../../ui/dom';
import { drawCrater, sprite } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';

const PLANE_W = 170;
const PLANE_START = -300;
const PLANE_END = 1000;
const PLANE_TIME = 2.6;

/** Siren, the square blinks red, a plane crosses, a bomb falls, the piece explodes. */
export function airStrike(stage: Stage, p: CutsceneParamsMap['airStrike']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const fx = stage.board.fx;
  const { x, y, cx, cy } = center(stage, p.square);

  tl.call(() => playSfx('siren'), [], 0);
  const blink = svgEl('rect', { x, y, width: SQ, height: SQ, fill: '#ff2020', opacity: 0 }, fx);
  tl.to(blink, { opacity: 0.6, duration: 0.25, repeat: 9, yoyo: true, ease: 'none' }, 0);

  const planeY = Math.max(-70, cy - 170);
  const plane = sprite(fx, 'plane', { width: PLANE_W, height: 56, fill: '#56626b', label: 'PLANE' });
  gsap.set(plane, { x: PLANE_START, y: planeY });
  tl.to(plane, { x: PLANE_END, duration: PLANE_TIME, ease: 'none' }, 0.5);

  // The bomb leaves when the plane's middle is above the target.
  const dropAt = 0.5 + (PLANE_TIME * (cx - PLANE_W / 2 - PLANE_START)) / (PLANE_END - PLANE_START);
  const bomb = sprite(fx, 'bomb', { width: 22, height: 34, fill: '#222222', label: '' });
  gsap.set(bomb, { x: cx - 11, y: planeY + 40, opacity: 0 });
  tl.set(bomb, { opacity: 1 }, dropAt);
  tl.call(() => playSfx('whistle'), [], dropAt);
  tl.to(bomb, { y: cy - 17, duration: 0.8, ease: 'power2.in' }, dropAt);

  const boomAt = dropAt + 0.8;
  tl.set(bomb, { opacity: 0 }, boomAt);
  tl.set(blink, { opacity: 0 }, boomAt);
  tl.call(() => playSfx('explosion'), [], boomAt);
  ['#ff5a1f', '#ffb347', '#fff3b0'].forEach((fill, i) => {
    const c = svgEl('circle', { cx, cy, r: 75 - i * 18, fill, opacity: 0 }, fx);
    tl.fromTo(
      c,
      { scale: 0, opacity: 1, svgOrigin: `${cx} ${cy}` },
      { scale: 1.3, duration: 0.45, ease: 'power3.out' },
      boomAt + i * 0.05,
    );
    tl.to(c, { opacity: 0, duration: 0.6 }, boomAt + 0.45);
  });
  const body = stage.board.pieceBody(p.pieceId);
  if (body) tl.to(body, { opacity: 0, duration: 0.1 }, boomAt + 0.1);
  tl.fromTo(stage.board.el, { x: -7 }, { x: 7, duration: 0.05, repeat: 7, yoyo: true, clearProps: 'x' }, boomAt);

  const crater = drawCrater(fx, x, y, SQ);
  gsap.set(crater, { opacity: 0 });
  tl.to(crater, { opacity: 1, duration: 0.4 }, boomAt + 0.4);
  tl.to({}, { duration: 0.6 }); // let the smoke settle
  return tl;
}
