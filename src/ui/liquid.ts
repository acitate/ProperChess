/**
 * A liquid on the board, seen from above: a shallow-water simulation on a
 * grid (the "virtual pipes" model: water flows between neighboring cells in
 * proportion to the difference in their surface heights, and keeps its
 * momentum). The board's edges are walls.
 *
 * A thin film sticks to the board (surface tension): a cell gives water
 * away only above its retention depth. So a little water makes a puddle that
 * grows as more is poured, with an uneven edge from the retention varying
 * across the board, and enough water covers the whole board evenly.
 *
 * On top of that, a damped wave field carries the ripples from drops.
 * Everything is drawn into a small canvas, scaled up smoothly, shaded by the
 * slope of the surface.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const XHTML_NS = 'http://www.w3.org/1999/xhtml';

/** Simulation step, in seconds. Frames run as many steps as fit. */
const STEP = 1 / 240;
/** Gravity in the flow, in cells²/s² per unit of depth: waves travel at about sqrt(G·depth) cells/s. */
const G = 1600;
/** Momentum kept per step (viscosity and friction with the board). */
const FLOW_KEEP = 0.992;
/** Average depth the board holds back, in units of the final depth. */
const RETENTION = 0.55;
/** The ripples' speed (squared, in cells per ripple step) and how much of them survives a step. */
const RIPPLE_C2 = 0.22;
const RIPPLE_KEEP = 0.975;
/** Viscosity of the ripples: the grid's shortest waves look like noise, so they fade first. */
const RIPPLE_SMOOTH = 0.06;
/** Depth at which the liquid looks fully opaque (as opaque as it gets). */
const OPAQUE_DEPTH = 0.35;
/** The finished flood's look; matches `.flood-water` so the two swap seamlessly. */
const COLOR = [232, 197, 58] as const;
const ALPHA = 0.72;

export class Puddle {
  /** The layer element: put it under the pieces. */
  readonly el: SVGForeignObjectElement;
  private readonly n: number;
  private readonly cell: number;
  private readonly h: Float32Array;
  private readonly ret: Float32Array;
  private readonly fL: Float32Array;
  private readonly fR: Float32Array;
  private readonly fT: Float32Array;
  private readonly fB: Float32Array;
  private ripple: Float32Array;
  private ripplePrev: Float32Array;
  private rippleNext: Float32Array;
  /** The surface as drawn (depth and ripples, slightly blurred), for shading and tilting. */
  private readonly surface: Float32Array;
  private readonly scratch: Float32Array;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly image: ImageData | null;
  private carry = 0;
  private rippleCarry = 0;

  /**
   * @param size the board's size in board units (the puddle covers it)
   * @param n grid cells per side
   */
  constructor(parent: SVGGElement, size: number, n = 64) {
    this.n = n;
    this.cell = size / n;
    const cells = n * n;
    this.h = new Float32Array(cells);
    this.fL = new Float32Array(cells);
    this.fR = new Float32Array(cells);
    this.fT = new Float32Array(cells);
    this.fB = new Float32Array(cells);
    this.ripple = new Float32Array(cells);
    this.ripplePrev = new Float32Array(cells);
    this.rippleNext = new Float32Array(cells);
    this.surface = new Float32Array(cells);
    this.scratch = new Float32Array(cells);
    this.ret = retentionMap(n);

    this.el = document.createElementNS(SVG_NS, 'foreignObject');
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: size, height: size })) this.el.setAttribute(k, String(v));
    this.el.setAttribute('class', 'liquid');
    const canvas = document.createElementNS(XHTML_NS, 'canvas') as HTMLCanvasElement;
    canvas.width = n;
    canvas.height = n;
    Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' });
    this.el.appendChild(canvas);
    parent.appendChild(this.el);
    this.ctx = canvas.getContext('2d');
    this.image = this.ctx?.createImageData(n, n) ?? null;
  }

  /** Total water poured on the board so far, in units of "the whole board at final depth". */
  get fullness(): number {
    let sum = 0;
    for (const v of this.h) sum += v;
    return sum / (this.n * this.n);
  }

  /**
   * Add water at a board point. `amount` is in units of the whole board at
   * final depth (1 fills the board); it spreads over a small disk.
   */
  pour(x: number, y: number, amount: number, radius = 1.6): void {
    const cx = x / this.cell - 0.5;
    const cy = y / this.cell - 0.5;
    const r = Math.ceil(radius);
    const cells: [number, number][] = [];
    let total = 0;
    for (let j = Math.floor(cy) - r; j <= Math.ceil(cy) + r; j++) {
      for (let i = Math.floor(cx) - r; i <= Math.ceil(cx) + r; i++) {
        if (i < 0 || j < 0 || i >= this.n || j >= this.n) continue;
        const w = Math.max(0, 1 - Math.hypot(i - cx, j - cy) / (radius + 0.5));
        if (w > 0) {
          cells.push([j * this.n + i, w]);
          total += w;
        }
      }
    }
    if (total === 0) return;
    const volume = amount * this.n * this.n;
    for (const [k, w] of cells) this.h[k] = this.h[k]! + (volume * w) / total;
  }

  /** Push the surface down at a board point, over a small disk: rings spread from there. */
  disturb(x: number, y: number, strength: number): void {
    const cx = x / this.cell - 0.5;
    const cy = y / this.cell - 0.5;
    const r = this.ripple;
    for (let j = Math.floor(cy) - 2; j <= Math.ceil(cy) + 2; j++) {
      for (let i = Math.floor(cx) - 2; i <= Math.ceil(cx) + 2; i++) {
        if (i < 0 || j < 0 || i >= this.n || j >= this.n) continue;
        const d2 = (i - cx) ** 2 + (j - cy) ** 2;
        const k = j * this.n + i;
        r[k] = r[k]! - strength * Math.exp(-d2 / 2);
      }
    }
  }

  /** Depth at a board point, in units of the final depth. */
  depthAt(x: number, y: number): number {
    return this.h[this.index(x, y)]!;
  }

  /** The surface's height above rest at a board point (ripples and waves), for bobbing. */
  surfaceAt(x: number, y: number): number {
    return this.ripple[this.index(x, y)]!;
  }

  /** Slope of the drawn surface at a board point (rise per cell, x and y), for tilting. */
  slopeAt(x: number, y: number): { x: number; y: number } {
    const n = this.n;
    const k = this.index(x, y);
    const i = k % n;
    const j = (k - i) / n;
    const s = this.surface;
    const l = i > 0 ? k - 1 : k;
    const r = i < n - 1 ? k + 1 : k;
    const t = j > 0 ? k - n : k;
    const b = j < n - 1 ? k + n : k;
    return { x: (s[r]! - s[l]!) / 2, y: (s[b]! - s[t]!) / 2 };
  }

  /** The flow at a board point, in board units per second. */
  flowAt(x: number, y: number): { u: number; v: number } {
    const n = this.n;
    const k = this.index(x, y);
    const i = k % n;
    const j = (k - i) / n;
    const d = Math.max(this.h[k]!, 0.08);
    // Net flux through the cell in each direction, averaged over its two faces.
    const inL = i > 0 ? this.fR[k - 1]! : 0;
    const inR = i < n - 1 ? this.fL[k + 1]! : 0;
    const inT = j > 0 ? this.fB[k - n]! : 0;
    const inB = j < n - 1 ? this.fT[k + n]! : 0;
    const u = (inL - this.fL[k]! + this.fR[k]! - inR) / 2 / d;
    const v = (inT - this.fT[k]! + this.fB[k]! - inB) / 2 / d;
    return { u: u * this.cell, v: v * this.cell };
  }

  /** Advance by `dt` seconds of real time. */
  update(dt: number): void {
    this.carry = Math.min(this.carry + dt, 0.1); // after a stall, don't try to catch up
    while (this.carry >= STEP) {
      this.flowStep(STEP);
      this.carry -= STEP;
    }
    this.rippleCarry = Math.min(this.rippleCarry + dt, 0.1);
    while (this.rippleCarry >= 1 / 60) {
      this.rippleStep();
      this.rippleCarry -= 1 / 60;
    }
  }

  render(): void {
    const { ctx, image } = this;
    if (!ctx || !image) return;
    const n = this.n;
    const data = image.data;
    const { h } = this;
    this.updateSurface();
    const surf = this.surface;
    const s = (k: number): number => surf[k]!;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const o = k * 4;
        const depth = h[k]!;
        if (depth < 0.02) {
          data[o + 3] = 0;
          continue;
        }
        // Light from the top left: surfaces facing it are lighter.
        const gx = s(i < n - 1 ? k + 1 : k) - s(i > 0 ? k - 1 : k);
        const gy = s(j < n - 1 ? k + n : k) - s(j > 0 ? k - n : k);
        const facing = Math.max(-1, Math.min(1, (-gx - gy) * 1.1));
        const shine = facing > 0.25 ? (facing - 0.25) * 1.3 : 0;
        const shade = 1 + facing * 0.35;
        data[o] = Math.min(255, COLOR[0]! * shade + shine * 255);
        data[o + 1] = Math.min(255, COLOR[1]! * shade + shine * 255);
        data[o + 2] = Math.min(255, COLOR[2]! * shade + shine * 200);
        const cover = Math.min(1, depth / OPAQUE_DEPTH);
        data[o + 3] = Math.round(255 * Math.min(0.95, ALPHA * cover * cover * (3 - 2 * cover) + shine * 0.2));
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  destroy(): void {
    this.el.remove();
  }

  private index(x: number, y: number): number {
    const i = Math.max(0, Math.min(this.n - 1, Math.floor(x / this.cell)));
    const j = Math.max(0, Math.min(this.n - 1, Math.floor(y / this.cell)));
    return j * this.n + i;
  }

  /** Depth and ripples, blurred over 3×3 cells. */
  private updateSurface(): void {
    const { n, h, ripple, scratch, surface } = this;
    for (let k = 0; k < n * n; k++) scratch[k] = Math.min(h[k]!, 2) * 0.35 + ripple[k]!;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        let sum = 0;
        let w = 0;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const x = i + di;
            const y = j + dj;
            if (x < 0 || y < 0 || x >= n || y >= n) continue;
            const wt = di === 0 && dj === 0 ? 4 : di === 0 || dj === 0 ? 2 : 1;
            sum += scratch[y * n + x]! * wt;
            w += wt;
          }
        }
        surface[j * n + i] = sum / w;
      }
    }
  }

  private flowStep(dt: number): void {
    const { n, h, ret, fL, fR, fT, fB } = this;
    const a = dt * G;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const hk = h[k]!;
        // Flow toward each lower neighbor; none through the walls.
        let l = i > 0 ? Math.max(0, fL[k]! * FLOW_KEEP + a * (hk - h[k - 1]!)) : 0;
        let r = i < n - 1 ? Math.max(0, fR[k]! * FLOW_KEEP + a * (hk - h[k + 1]!)) : 0;
        let t = j > 0 ? Math.max(0, fT[k]! * FLOW_KEEP + a * (hk - h[k - n]!)) : 0;
        let b = j < n - 1 ? Math.max(0, fB[k]! * FLOW_KEEP + a * (hk - h[k + n]!)) : 0;
        // Only water above the retained film can leave, and no more than there is.
        const out = (l + r + t + b) * dt;
        const free = Math.max(0, hk - ret[k]!);
        if (out > free) {
          const scale = out > 0 ? free / out : 0;
          l *= scale;
          r *= scale;
          t *= scale;
          b *= scale;
        }
        fL[k] = l;
        fR[k] = r;
        fT[k] = t;
        fB[k] = b;
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const inflow =
          (i > 0 ? fR[k - 1]! : 0) + (i < n - 1 ? fL[k + 1]! : 0) + (j > 0 ? fB[k - n]! : 0) + (j < n - 1 ? fT[k + n]! : 0);
        h[k] = Math.max(0, h[k]! + dt * (inflow - fL[k]! - fR[k]! - fT[k]! - fB[k]!));
      }
    }
  }

  private rippleStep(): void {
    const { n, h } = this;
    const cur = this.ripple;
    const prev = this.ripplePrev;
    const next = this.rippleNext;
    const wet = (q: number): boolean => h[q]! >= 0.05;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        if (!wet(k)) {
          next[k] = 0;
          continue;
        }
        // lap: the wave's pull from the neighbors. lapD: the same for the
        // change since the last step, the viscous term that damps the
        // shortest waves the most. Dry neighbors and walls reflect: they
        // count as this cell, adding nothing.
        const c = cur[k]!;
        const dc = c - prev[k]!;
        let lap = 0;
        let lapD = 0;
        if (i > 0 && wet(k - 1)) {
          lap += cur[k - 1]! - c;
          lapD += cur[k - 1]! - prev[k - 1]! - dc;
        }
        if (i < n - 1 && wet(k + 1)) {
          lap += cur[k + 1]! - c;
          lapD += cur[k + 1]! - prev[k + 1]! - dc;
        }
        if (j > 0 && wet(k - n)) {
          lap += cur[k - n]! - c;
          lapD += cur[k - n]! - prev[k - n]! - dc;
        }
        if (j < n - 1 && wet(k + n)) {
          lap += cur[k + n]! - c;
          lapD += cur[k + n]! - prev[k + n]! - dc;
        }
        next[k] = (c + dc + RIPPLE_C2 * lap + RIPPLE_SMOOTH * lapD) * RIPPLE_KEEP;
      }
    }
    this.rippleNext = prev;
    this.ripplePrev = cur;
    this.ripple = next;
  }

}

/**
 * How much each cell holds back: RETENTION on average, varying smoothly
 * across the board so the puddle's edge is uneven, always below the final
 * depth so the board ends up evenly covered.
 */
function retentionMap(n: number): Float32Array {
  const coarse = 9;
  const noise = Array.from({ length: coarse * coarse }, () => Math.random());
  const at = (x: number, y: number): number => noise[y * coarse + x]!;
  const out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const fx = (i / (n - 1)) * (coarse - 1);
      const fy = (j / (n - 1)) * (coarse - 1);
      const x0 = Math.min(coarse - 2, Math.floor(fx));
      const y0 = Math.min(coarse - 2, Math.floor(fy));
      const tx = smooth(fx - x0);
      const ty = smooth(fy - y0);
      const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
      const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
      const v = top * (1 - ty) + bottom * ty;
      out[j * n + i] = RETENTION * (0.55 + 0.9 * v);
    }
  }
  return out;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
