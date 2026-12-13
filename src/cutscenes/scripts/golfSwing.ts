import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import { svgEl } from '../../ui/dom';
import { drawMech } from '../../ui/pieceDecor';
import { sprite } from '../../ui/sprites';
import { center } from '../stage';
import type { Stage } from '../stage';

/**
 * White's queen walks up to the mech, waggles a golf club and swings. The
 * mech flies off the board and out of the browser window ("fore!"); the
 * queen walks back.
 */
export function golfSwing(stage: Stage, p: CutsceneParamsMap['golfSwing']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const board = stage.board;
  const q = center(stage, p.queen);
  const m = center(stage, p.mech);
  const queen = board.pieceEl(p.queenId);
  const mechEl = board.pieceEl(p.mechId);

  // Stand just left of (or right of) the mech, facing it.
  const side = q.x <= m.x ? -1 : 1;
  const spot = { x: m.x + side * 130, y: m.y };
  if (queen) {
    queen.parentNode?.appendChild(queen);
    tl.to(queen, { ...spot, duration: 1.4, ease: 'power1.inOut' }, 0.2);
  }

  const club = sprite(board.fx, 'golf-club', { width: 12, height: 90, fill: '#c9ced6', label: '' });
  const pivot = { x: spot.x + 50 - side * -20, y: spot.y + 20 };
  gsap.set(club, { x: pivot.x - 6, y: pivot.y, opacity: 0, rotation: side * 30, transformOrigin: '50% 0%' });
  tl.to(club, { opacity: 1, duration: 0.2 }, 1.6);
  tl.to(club, { rotation: side * 10, duration: 0.25, repeat: 3, yoyo: true, ease: 'sine.inOut' }, 1.8);
  tl.to(club, { rotation: side * 120, duration: 0.35, ease: 'power2.in' }, 2.9);
  tl.to(club, { rotation: side * -70, duration: 0.18, ease: 'power3.out' }, 3.25);
  tl.call(() => playSfx('fore'), [], 3.3);

  // The mech leaves the board through the page overlay, out of the window.
  tl.call(() => launch(stage, mechEl, side), [], 3.3);
  tl.to(club, { opacity: 0, duration: 0.3 }, 3.9);
  if (queen) tl.to(queen, { x: q.x, y: q.y, duration: 1.3, ease: 'power1.inOut' }, 4.1);
  tl.to({}, { duration: 0.3 });
  return tl;
}

function launch(stage: Stage, mechEl: SVGGElement | undefined, side: number): void {
  if (!mechEl) return;
  const rect = mechEl.getBoundingClientRect();
  gsap.set(mechEl, { opacity: 0 });
  const box = document.createElement('div');
  box.className = 'mech-fly';
  Object.assign(box.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  const svg = svgEl('svg', { viewBox: '-50 -50 200 200' });
  drawMech(svgEl('g', {}, svg));
  box.appendChild(svg);
  document.body.appendChild(box);
  gsap.to(box, {
    x: side * -1 * (window.innerWidth + rect.width),
    y: -(rect.top + rect.height + 200),
    rotation: side * -720,
    scale: 0.35,
    duration: 1.6,
    ease: 'power2.in',
    onComplete: () => box.remove(),
  });
  stage.afterVisual(() => box.remove());
}
