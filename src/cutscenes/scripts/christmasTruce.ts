import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { sprite } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';

/**
 * Snow and the carol start. The pawn pair steps out to the middle of the
 * board, kicks a ball back and forth, swaps presents and goes back.
 */
export function christmasTruce(stage: Stage, p: CutsceneParamsMap['christmasTruce']): gsap.core.Timeline {
  const tl = gsap.timeline();
  stage.effects.begin('truce');
  const board = stage.board;
  const white = board.pieceEl(p.whiteId);
  const black = board.pieceEl(p.blackId);
  if (!white || !black) return tl.to({}, { duration: 2 });
  const w = center(stage, p.white);
  const b = center(stage, p.black);
  // Side by side in the middle of the board, the White pawn on the left.
  const spotW = { x: 250, y: 350 };
  const spotB = { x: 450, y: 350 };
  for (const el of [white, black]) el.parentNode?.appendChild(el);

  tl.to(white, { ...spotW, duration: 1.2, ease: 'power1.inOut' }, 0.5);
  tl.to(black, { ...spotB, duration: 1.2, ease: 'power1.inOut' }, 0.5);

  const ball = sprite(board.fx, 'football', { width: 26, height: 26, fill: '#ffffff', label: '', round: true });
  const left = spotW.x + 80;
  const right = spotB.x + 6;
  const ground = 420;
  gsap.set(ball, { x: left, y: ground, opacity: 0 });
  tl.to(ball, { opacity: 1, duration: 0.2 }, 1.7);
  let t = 1.9;
  for (let i = 0; i < 6; i++) {
    const to = i % 2 === 0 ? right : left;
    tl.to(ball, { x: to, duration: 0.55, ease: 'none' }, t);
    tl.to(ball, { y: ground - 45, duration: 0.275, ease: 'power1.out', yoyo: true, repeat: 1 }, t);
    tl.to(ball, { rotation: `+=${i % 2 === 0 ? 360 : -360}`, transformOrigin: '50% 50%', duration: 0.55 }, t);
    t += 0.6;
  }
  tl.to(ball, { opacity: 0, duration: 0.3 }, t);

  // Presents change hands.
  const gift1 = sprite(board.fx, 'present', { width: 30, height: 30, fill: '#c0392b', label: '' });
  const gift2 = sprite(board.fx, 'present', { width: 30, height: 30, fill: '#27ae60', label: '' });
  gsap.set(gift1, { x: spotW.x + 35, y: spotW.y - 25, opacity: 0 });
  gsap.set(gift2, { x: spotB.x + 35, y: spotB.y - 25, opacity: 0 });
  tl.to([gift1, gift2], { opacity: 1, duration: 0.3 }, t + 0.2);
  tl.to(gift1, { x: spotB.x + 35, y: spotB.y - 55, duration: 0.8, ease: 'power1.inOut' }, t + 0.6);
  tl.to(gift2, { x: spotW.x + 35, y: spotW.y - 55, duration: 0.8, ease: 'power1.inOut' }, t + 0.6);
  tl.to([gift1, gift2], { opacity: 0, duration: 0.4 }, t + 1.8);

  // Back to their squares.
  tl.to(white, { x: w.x, y: w.y, duration: 1.2, ease: 'power1.inOut' }, t + 2);
  tl.to(black, { x: b.x, y: b.y, duration: 1.2, ease: 'power1.inOut' }, t + 2);
  return tl;
}
