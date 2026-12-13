import type { ViewPiece } from '../shared/view';
import { svgEl } from './dom';

const BASE = import.meta.env.BASE_URL;

/**
 * Extra art on a piece, inside its body so it moves, spins and shakes with
 * it: the spy's mustache and glasses, the former knight's sword, and the
 * troller's badge on a disguised piece. Drawn in code, with the art file on
 * top (an empty placeholder until the art exists).
 */
export function decorate(body: SVGGElement, p: Pick<ViewPiece, 'look' | 'badge'>): void {
  const key = `${p.look ?? ''}|${p.badge ?? ''}`;
  if (body.dataset.decor === key) return;
  body.dataset.decor = key;
  body.querySelector(':scope > .look')?.remove();
  body.querySelector(':scope > .badge')?.remove();
  if (p.look === 'spy') drawSpy(body);
  if (p.look === 'sword') drawSword(body);
  if (p.badge) drawBadge(body, p.badge);
}

function drawSpy(body: SVGGElement): void {
  const g = svgEl('g', { class: 'look look-spy' }, body);
  // Glasses over the pawn's head, a big mustache under them.
  for (const cx of [44, 56]) svgEl('circle', { cx, cy: 27, r: 5, fill: 'rgba(200,230,255,0.5)', stroke: '#111', 'stroke-width': 2 }, g);
  svgEl('line', { x1: 49, y1: 27, x2: 51, y2: 27, stroke: '#111', 'stroke-width': 2 }, g);
  svgEl('path', { d: 'M38 36 Q44 31 50 35 Q56 31 62 36 Q56 40 50 37 Q44 40 38 36 Z', fill: '#2b1a10' }, g);
  svgEl('image', { href: `${BASE}sprites/disguise.svg`, width: 100, height: 100 }, g);
}

function drawSword(body: SVGGElement): void {
  const g = svgEl('g', { class: 'look look-sword' }, body);
  svgEl('line', { x1: 70, y1: 62, x2: 88, y2: 14, stroke: '#c9ced6', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
  svgEl('line', { x1: 64, y1: 54, x2: 80, y2: 60, stroke: '#7a5530', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
  svgEl('image', { href: `${BASE}sprites/sword.svg`, width: 100, height: 100 }, g);
}

function drawBadge(body: SVGGElement, badge: 'spy' | 'cardboard'): void {
  const g = svgEl('g', { class: 'badge' }, body);
  svgEl('circle', { cx: 15, cy: 15, r: 12, fill: badge === 'spy' ? '#6a3fb5' : '#a8742c', stroke: '#fff', 'stroke-width': 2 }, g);
  const t = svgEl('text', { x: 15, y: 20, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 800, fill: '#fff' }, g);
  t.textContent = badge === 'spy' ? 'S' : 'C';
}
