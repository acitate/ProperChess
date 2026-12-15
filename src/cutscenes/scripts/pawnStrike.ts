import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import type { Square } from '../../shared/types';
import { rankOf } from '../../shared/types';
import { svgEl } from '../../ui/dom';
import { sprite } from '../../ui/sprites';
import { BANNER_TEXT } from '../../ui/strikeDecor';
import { center } from '../stage';
import type { Stage } from '../stage';

/**
 * Red pamphlets drift down onto White's pawns and a red sickle and hammer rises.
 * The pawns put on their costumes and the union banner unrolls behind them.
 */
export function pawnStrike(stage: Stage, p: CutsceneParamsMap['pawnStrike']): gsap.core.Timeline {
  const tl = gsap.timeline();
  stage.effects.begin('strike');
  const fx = stage.board.fx;

  p.pawns.forEach((sq, i) => {
    const { cx, cy } = center(stage, sq);
    for (let k = 0; k < 3; k++) {
      const leaf = sprite(fx, 'pamphlet', { width: 18, height: 24, fill: '#d63a2f', label: '' });
      const startX = cx - 9 + (k ? 30 : -30);
      gsap.set(leaf, { x: startX, y: -60, rotation: k ? 25 : -25, transformOrigin: '50% 50%' });
      const at = 0.2 + i * 0.18 + k * 0.35;
      tl.to(leaf, { y: cy - 20, duration: 1.6, ease: 'sine.in' }, at);
      tl.to(leaf, { x: cx - 9, rotation: k ? -15 : 15, duration: 1.6, ease: 'sine.inOut' }, at);
      tl.to(leaf, { opacity: 0, duration: 0.3 }, at + 1.7);
    }
  });

  const moon = sprite(fx, 'moon', { width: 150, height: 150, fill: '#c0392b', label: '☾', round: true });
  gsap.set(moon, { x: 690, y: 120, opacity: 0 });
  tl.to(moon, { y: -85, opacity: 1, duration: 2.4, ease: 'power1.out' }, 0.3);

  // Costumes on, then the banner unrolls along the pawns' rank.
  tl.call(() => stage.board.showStrike(true), [], 2.4);
  const counts = new Map<number, number>();
  for (const sq of p.pawns) counts.set(rankOf(sq), (counts.get(rankOf(sq)) ?? 0) + 1);
  const rank = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 2;
  const { y } = center(stage, `a${rank}` as Square);
  const banner = svgEl('g', {}, fx);
  svgEl('rect', { x: 0, y: y + 2, width: 800, height: 26, fill: '#b3261e' }, banner);
  const text = svgEl(
    'text',
    { x: 400, y: y + 20, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: '#ffd54a', 'letter-spacing': 1.5 },
    banner,
  );
  text.textContent = BANNER_TEXT;
  gsap.set(banner, { scaleX: 0, transformOrigin: '0% 50%' });
  tl.to(banner, { scaleX: 1, duration: 1.4, ease: 'power2.out' }, 2.6);
  // The board draws the real banner (behind the pawns) once the view arrives.
  stage.afterVisual(() => banner.remove());
  tl.to({}, { duration: 1 });
  return tl;
}
