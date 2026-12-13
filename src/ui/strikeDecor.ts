import type { Square } from '../shared/types';
import { FILES, fileOf, rankOf } from '../shared/types';
import type { ViewPiece } from '../shared/view';
import { svgEl } from './dom';
import { sprite } from './sprites';

const SIGNS = ['8 SQUARES, 8 HOURS', 'WHY CAN ONLY BISHOPS GO DIAGONAL', 'WE ARE NOT EXPENDABLE'];
const MONARCHY_SIGN = 'ABOLISH THE MONARCHY';
export const BANNER_TEXT = 'PAWNS’ WORKERS’ COLLECTIVE OF THE BOARD';

/**
 * Which striking pawn holds which sign: the pawn nearest White's king holds
 * "abolish the monarchy", three others (by file) hold the other signs.
 */
export function strikeSigns(pieces: readonly ViewPiece[]): Map<string, string> {
  const pawns = pieces.filter((p) => p.color === 'w' && p.type === 'p');
  const king = pieces.find((p) => p.color === 'w' && p.type === 'k');
  const col = (sq: Square) => FILES.indexOf(fileOf(sq));
  const signs = new Map<string, string>();
  let rest = [...pawns].sort((a, b) => a.square.localeCompare(b.square));
  if (king && rest.length > 0) {
    const dist = (p: ViewPiece) =>
      Math.max(Math.abs(col(p.square) - col(king.square)), Math.abs(rankOf(p.square) - rankOf(king.square)));
    const nearest = [...rest].sort((a, b) => dist(a) - dist(b) || a.square.localeCompare(b.square))[0]!;
    signs.set(nearest.id, MONARCHY_SIGN);
    rest = rest.filter((p) => p !== nearest);
  }
  rest.slice(0, SIGNS.length).forEach((p, i) => signs.set(p.id, SIGNS[i]!));
  return signs;
}

/** The rank most of White's pawns stand on: the banner hangs behind them. */
export function bannerRank(pieces: readonly ViewPiece[]): number {
  const counts = new Map<number, number>();
  for (const p of pieces) {
    if (p.color === 'w' && p.type === 'p') counts.set(rankOf(p.square), (counts.get(rankOf(p.square)) ?? 0) + 1);
  }
  let best = 2;
  let most = 0;
  for (const [rank, n] of counts) if (n > most) [best, most] = [rank, n];
  return best;
}

/** Costume of one striking pawn (inside its piece element, so it moves with it). */
export function drawPawnDecor(pieceEl: SVGGElement, sign: string | undefined): SVGGElement {
  const g = svgEl('g', { class: 'strike-deco' }, pieceEl);
  const hat = sprite(g, 'ushanka', { width: 40, height: 20, fill: '#5b3a24', label: '★', textColor: '#e23b2e' });
  hat.setAttribute('transform', 'translate(30 6)');
  // A small raised fist.
  svgEl('line', { x1: 70, y1: 58, x2: 80, y2: 36, stroke: '#1c1b19', 'stroke-width': 4 }, g);
  svgEl('circle', { cx: 81, cy: 32, r: 7, fill: '#f1c27d', stroke: '#1c1b19', 'stroke-width': 2 }, g);
  if (sign) drawSign(g, sign);
  return g;
}

function drawSign(parent: SVGGElement, text: string): void {
  const g = svgEl('g', { class: 'strike-sign' }, parent);
  svgEl('line', { x1: 22, y1: 60, x2: 22, y2: 0, stroke: '#7a5530', 'stroke-width': 4 }, g);
  const lines = wrap(text, 13);
  const h = 10 + lines.length * 11;
  svgEl('rect', { x: -20, y: -h, width: 84, height: h, rx: 3, fill: '#fffdf5', stroke: '#1c1b19', 'stroke-width': 2 }, g);
  lines.forEach((line, i) => {
    const t = svgEl(
      'text',
      { x: 22, y: -h + 14 + i * 11, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 800, fill: '#b3261e' },
      g,
    );
    t.textContent = line;
  });
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && (line + ' ' + word).length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The union banner, behind the pawns on their rank (row top at `y`). */
export function drawBanner(layer: SVGGElement, y: number): SVGGElement {
  const g = svgEl('g', { class: 'strike-banner' }, layer);
  svgEl('rect', { x: 0, y: y + 2, width: 800, height: 26, fill: '#b3261e', opacity: 0.92 }, g);
  const t = svgEl(
    'text',
    { x: 400, y: y + 20, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: '#ffd54a', 'letter-spacing': 1.5 },
    g,
  );
  t.textContent = BANNER_TEXT;
  return g;
}
