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
  /** Placeholder fill and label, shown until the PNG art loads. */
  fill: string;
  label: string;
  textColor?: string;
  /** Round placeholder (ball, moon) instead of a rounded rectangle. */
  round?: boolean;
}

/**
 * The art for a sprite: `public/sprites/<name>.png`, a transparent PNG
 * scaled into the given box (aspect ratio kept, centered). The elements in
 * `placeholder` are the shapes drawn in code; they show until the file
 * loads and are hidden once it does. An empty or missing file never loads,
 * so the placeholder stays.
 */
export function spriteArt(
  parent: SVGGElement,
  name: SpriteName,
  box: { x?: number; y?: number; width: number; height: number },
  placeholder: readonly Element[],
): SVGImageElement {
  const image = svgEl('image', { href: `${BASE}sprites/${name}.png`, ...box }, parent);
  image.addEventListener(
    'load',
    () => {
      for (const el of placeholder) el.setAttribute('display', 'none');
    },
    { once: true },
  );
  return image;
}

/**
 * An event sprite: its PNG art, or a labeled placeholder shape until the
 * art exists. Position it by tweening x/y on the returned group; its origin
 * is the sprite's top-left corner.
 */
export function sprite(parent: SVGGElement, name: SpriteName, style: SpriteStyle): SVGGElement {
  const g = svgEl('g', { class: `sprite sprite-${name}` }, parent);
  const { width, height } = style;
  const rect = svgEl(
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
  spriteArt(g, name, { width, height }, [rect, text]);
  return g;
}

/** The crater mark left by an Air Strike: its art, or a mark drawn in code until the art exists. */
export function drawCrater(parent: SVGGElement, x: number, y: number, size: number): SVGGElement {
  const g = svgEl('g', { class: 'crater', transform: `translate(${x} ${y})` }, parent);
  const mark = svgEl('g', {}, g);
  const c = size / 2;
  svgEl('ellipse', { cx: c, cy: c + 6, rx: size * 0.42, ry: size * 0.3, fill: '#4a3b2a', opacity: 0.75 }, mark);
  svgEl('ellipse', { cx: c, cy: c + 8, rx: size * 0.3, ry: size * 0.19, fill: '#2b2118', opacity: 0.85 }, mark);
  for (const [dx, dy, r] of [[-34, -10, 6], [30, -14, 5], [36, 20, 7], [-30, 26, 5]] as const) {
    svgEl('circle', { cx: c + dx, cy: c + dy, r, fill: '#4a3b2a', opacity: 0.7 }, mark);
  }
  spriteArt(g, 'crater', { width: size, height: size }, [mark]);
  return g;
}
