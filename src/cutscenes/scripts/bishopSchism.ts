import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import type { Square } from '../../shared/types';
import { svgEl } from '../../ui/dom';
import { center } from '../stage';
import type { Stage } from '../stage';

const LIGHT_LINES = ['The diagonal begins at the top.', 'Light squares are holier.'];
const DARK_LINES = ['Heresy.', 'Dark squares were here first.'];

function isLight(sq: Square): boolean {
  return ('abcdefgh'.indexOf(sq[0]!) + Number(sq[1])) % 2 === 0;
}

/** A speech bubble above a square's center, drawn in the effects layer. */
function bubble(fx: SVGGElement, cx: number, top: number, text: string): SVGGElement {
  const g = svgEl('g', { opacity: 0 }, fx);
  const w = Math.max(70, text.length * 8.2 + 24);
  const x = Math.min(Math.max(cx - w / 2, -40), 840 - w);
  svgEl('rect', { x, y: top - 48, width: w, height: 38, rx: 12, fill: '#fff', stroke: '#1c1b19', 'stroke-width': 2.5 }, g);
  svgEl('path', { d: `M${cx - 8} ${top - 11} L${cx} ${top + 4} L${cx + 8} ${top - 11} Z`, fill: '#fff', stroke: '#1c1b19', 'stroke-width': 2.5 }, g);
  svgEl('rect', { x: cx - 7, y: top - 13, width: 14, height: 4, fill: '#fff' }, g);
  const t = svgEl('text', { x: x + w / 2, y: top - 24, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: '#1c1b19' }, g);
  t.textContent = text;
  return g;
}

/**
 * The two bishops argue in speech bubbles; the one who leaves storms off to
 * the Sect area beside the board.
 */
export function bishopSchism(stage: Stage, p: CutsceneParamsMap['bishopSchism']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const fx = stage.board.fx;
  const light = isLight(p.leaving) ? p.leaving : p.staying;
  const dark = light === p.leaving ? p.staying : p.leaving;
  const L = center(stage, light);
  const D = center(stage, dark);
  const lines: [typeof L, string][] = [
    [L, LIGHT_LINES[0]!],
    [D, DARK_LINES[0]!],
    [L, LIGHT_LINES[1]!],
    [D, DARK_LINES[1]!],
  ];
  lines.forEach(([at, text], i) => {
    const b = bubble(fx, at.cx, at.y + 8, text);
    const t = 0.3 + i * 1.5;
    tl.to(b, { opacity: 1, duration: 0.2 }, t);
    tl.to(b, { opacity: 0, duration: 0.2 }, t + 1.3);
  });

  const el = stage.board.pieceEl(p.leavingId);
  const body = stage.board.pieceBody(p.leavingId);
  if (el && body) {
    el.parentNode?.appendChild(el);
    tl.to(body, { rotation: -8, transformOrigin: '50% 100%', duration: 0.15, yoyo: true, repeat: 3 }, 6.3);
    // Off the left edge, toward the Sect area.
    tl.to(el, { x: -150, duration: 1.3, ease: 'power2.in' }, 6.9);
    tl.to(body, { opacity: 0, duration: 0.3 }, 7.9);
  }
  tl.to({}, { duration: 0.2 });
  return tl;
}
