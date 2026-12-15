import type { ViewPiece } from '../shared/view';
import { svgEl } from './dom';
import { spriteArt } from './sprites';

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
  // The mech replaces the queen's drawing with its own, two squares wide.
  const img = body.querySelector<SVGImageElement>(':scope > image');
  if (img) img.style.visibility = p.look === 'mech' ? 'hidden' : '';
  if (p.look === 'mech') drawMech(body);
  if (p.look === 'spy') drawSpy(body);
  if (p.look === 'sword') drawSword(body);
  if (p.badge) drawBadge(body, p.badge);
}

function drawSpy(body: SVGGElement): void {
  const g = svgEl('g', { class: 'look look-spy' }, body);
  const ph = svgEl('g', {}, g);
  // Glasses over the pawn's head, a big mustache under them.
  for (const cx of [44, 56]) svgEl('circle', { cx, cy: 27, r: 5, fill: 'rgba(200,230,255,0.5)', stroke: '#111', 'stroke-width': 2 }, ph);
  svgEl('line', { x1: 49, y1: 27, x2: 51, y2: 27, stroke: '#111', 'stroke-width': 2 }, ph);
  svgEl('path', { d: 'M38 36 Q44 31 50 35 Q56 31 62 36 Q56 40 50 37 Q44 40 38 36 Z', fill: '#2b1a10' }, ph);
  spriteArt(g, 'disguise', { x: 20 , y: 8 , width: 65, height: 65 }, [ph]);
}

function drawSword(body: SVGGElement): void {
  const g = svgEl('g', { class: 'look look-sword' }, body);
  const ph = svgEl('g', {}, g);
  svgEl('line', { x1: 70, y1: 62, x2: 88, y2: 14, stroke: '#c9ced6', 'stroke-width': 4, 'stroke-linecap': 'round' }, ph);
  svgEl('line', { x1: 64, y1: 54, x2: 80, y2: 60, stroke: '#7a5530', 'stroke-width': 4, 'stroke-linecap': 'round' }, ph);
  spriteArt(g, 'sword', { x: 50 , y: 40 , width: 50, height: 50 }, [ph]);
}

function drawBadge(body: SVGGElement, badge: 'spy' | 'cardboard'): void {
  const g = svgEl('g', { class: 'badge' }, body);
  svgEl('circle', { cx: 15, cy: 15, r: 12, fill: badge === 'spy' ? '#6a3fb5' : '#a8742c', stroke: '#fff', 'stroke-width': 2 }, g);
  const t = svgEl('text', { x: 15, y: 20, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 800, fill: '#fff' }, g);
  t.textContent = badge === 'spy' ? 'S' : 'C';
}

/** The Megachessatron: about 2×2 squares, centered on its own square. */
export function drawMech(parent: SVGGElement): SVGGElement {
  const g = svgEl('g', { class: 'look look-mech' }, parent);
  const ph = svgEl('g', {}, g);
  svgEl('rect', { x: -40, y: -50, width: 180, height: 195, rx: 18, fill: '#3b3f46', stroke: '#111', 'stroke-width': 5 }, ph);
  svgEl('rect', { x: -15, y: -30, width: 130, height: 45, rx: 8, fill: '#1c1e22' }, ph);
  for (const cx of [20, 80]) svgEl('circle', { cx, cy: -8, r: 12, fill: '#ff3b2f' }, ph);
  for (const x of [-25, 75]) svgEl('rect', { x, y: 30, width: 50, height: 100, rx: 6, fill: '#565b63', stroke: '#111', 'stroke-width': 3 }, ph);
  const t = svgEl('text', { x: 50, y: 150 - 18, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 900, fill: '#ffd54a', 'letter-spacing': 1 }, ph);
  t.textContent = 'MEGACHESSATRON';
  spriteArt(g, 'mech', { x: -110, y: -140, width: 300, height: 300 }, [ph]);
  return g;
}

/** The Golf Swing hint on a White queen: a pulsing gold outline and a golf club. */
export function drawGolfHint(body: SVGGElement): void {
  if (body.querySelector(':scope > .golf-hint')) return;
  const g = svgEl('g', { class: 'golf-hint' }, body);
  svgEl('circle', { cx: 50, cy: 52, r: 44, class: 'golf-ring' }, g);
  const club = svgEl('g', {}, g);
  svgEl('line', { x1: 80, y1: 18, x2: 92, y2: 84, stroke: '#ddd', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, club);
  svgEl('path', { d: 'M86 82 L100 80 L100 88 L88 89 Z', fill: '#c9ced6', stroke: '#333', 'stroke-width': 1.5 }, club);
  // The ring stays: it is the hint. The art replaces only the club.
  spriteArt(g, 'golf-club', { width: 100, height: 100 }, [club]);
}
