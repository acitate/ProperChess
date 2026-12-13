import { svgEl } from './dom';

const BASE = import.meta.env.BASE_URL;

export type SpriteName =
  | 'plane'
  | 'bomb'
  | 'van'
  | 'box'
  | 'hr-officer'
  | 'stamp'
  | 'crater'
  | 'football'
  | 'present'
  | 'pamphlet'
  | 'moon'
  | 'ushanka'
  | 'pizza-box'
  | 'disguise'
  | 'sword'
  | 'mouse'
  | 'cutout-king'
  | 'mech'
  | 'golf-club';

export interface SpriteStyle {
  width: number;
  height: number;
  /** Placeholder fill and label, shown until the art file has content. */
  fill: string;
  label: string;
  textColor?: string;
  /** Round placeholder (ball, moon) instead of a rounded rectangle. */
  round?: boolean;
}

/**
 * An event sprite: `public/sprites/<name>.svg` drawn over a labeled
 * placeholder shape. Until the art exists the file is empty and only the
 * placeholder shows. Position it by tweening x/y on the returned group;
 * its origin is the sprite's top-left corner.
 */
export function sprite(parent: SVGGElement, name: SpriteName, style: SpriteStyle): SVGGElement {
  const g = svgEl('g', { class: `sprite sprite-${name}` }, parent);
  const { width, height } = style;
  svgEl(
    'rect',
    {
      width,
      height,
      rx: style.round ? width / 2 : Math.min(width, height) * 0.18,
      ry: style.round ? height / 2 : Math.min(width, height) * 0.18,
      fill: style.fill,
      stroke: '#1c1b19',
      'stroke-width': 3,
    },
    g,
  );
  const text = svgEl(
    'text',
    {
      x: width / 2,
      y: height / 2,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': Math.min(22, height * 0.4),
      'font-weight': 700,
      fill: style.textColor ?? '#ffffff',
      class: 'sprite-label',
    },
    g,
  );
  text.textContent = style.label;
  svgEl('image', { href: `${BASE}sprites/${name}.svg`, width, height }, g);
  return g;
}

/** The crater mark left by an Air Strike: drawn in code, with the art file on top. */
export function drawCrater(parent: SVGGElement, x: number, y: number, size: number): SVGGElement {
  const g = svgEl('g', { class: 'crater', transform: `translate(${x} ${y})` }, parent);
  const c = size / 2;
  svgEl('ellipse', { cx: c, cy: c + 6, rx: size * 0.42, ry: size * 0.3, fill: '#4a3b2a', opacity: 0.75 }, g);
  svgEl('ellipse', { cx: c, cy: c + 8, rx: size * 0.3, ry: size * 0.19, fill: '#2b2118', opacity: 0.85 }, g);
  for (const [dx, dy, r] of [[-34, -10, 6], [30, -14, 5], [36, 20, 7], [-30, 26, 5]] as const) {
    svgEl('circle', { cx: c + dx, cy: c + dy, r, fill: '#4a3b2a', opacity: 0.7 }, g);
  }
  svgEl('image', { href: `${BASE}sprites/crater.svg`, width: size, height: size }, g);
  return g;
}
