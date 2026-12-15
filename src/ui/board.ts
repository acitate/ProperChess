import { gsap } from 'gsap';
import type { Color, PieceId, Square } from '../shared/types';
import { FILES } from '../shared/types';
import type { PlayerView, ViewMove, ViewPiece } from '../shared/view';
import { htmlEl, svgEl } from './dom';
import { pieceUrl } from './pieces';
import { pickPromotion } from './promotion';
import { decorate, drawGolfHint } from './pieceDecor';
import { drawCrater } from './sprites';
import { bannerRank, drawBanner, drawPawnDecor, strikeSigns } from './strikeDecor';

/** Size of one square in board coordinates (the board is 800×800). */
export const SQ = 100;
const SIZE = SQ * 8;
const LIGHT = '#EBECD0';
const DARK = '#779556';
const MOVE_TIME = 0.15;
const DRAG_THRESHOLD = 4;

export interface BoardCallbacks {
  onMove(move: ViewMove): void;
  /** An own piece that reacts instead of moving was selected (a striking pawn). */
  onPoke?(sq: Square): void;
  /** The victim's queen was sent at the mech: the Golf Swing. */
  onGolf?(): void;
}

/** Picking squares for an event (troller only): clicks pick instead of moving. */
interface PickMode {
  targets: readonly Square[];
  picked: readonly Square[];
  onPick(sq: Square): void;
}

interface DragState {
  pointerId: number;
  from: Square;
  id: PieceId;
  startX: number;
  startY: number;
  moved: boolean;
  wasSelected: boolean;
}

/**
 * The chess board: one SVG, one element per piece keyed by piece id. It draws
 * whatever view it is given and turns clicks and drags into move requests; it
 * never decides what is legal (it only uses the view's legal-move list).
 */
export class Board {
  readonly el: HTMLDivElement;
  private readonly svg: SVGSVGElement;
  private readonly craterLayer: SVGGElement;
  private readonly highlightLayer: SVGGElement;
  private readonly strikeLayer: SVGGElement;
  private readonly glowLayer: SVGGElement;
  private readonly darkLayer: SVGGElement;
  private strikeKey = '';
  private darkKey = '';
  private readonly floodLayer: SVGGElement;
  private flooded = false;
  private readonly pieceLayer: SVGGElement;
  private readonly hintLayer: SVGGElement;
  /** Top layer for cutscene sprites and effects; may draw outside the board. */
  readonly fx: SVGGElement;
  private readonly pieceEls = new Map<PieceId, SVGGElement>();
  private craterKey = '';
  private locked = false;
  private pick: PickMode | null = null;
  private view: PlayerView | null = null;
  private selected: Square | null = null;
  private hover: Square | null = null;
  private drag: DragState | null = null;
  private promoting = false;

  constructor(
    private readonly orientation: Color,
    private readonly callbacks: BoardCallbacks,
  ) {
    this.el = htmlEl('div', 'board');
    this.svg = svgEl('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'board-svg' }, this.el);
    this.drawDefs();
    this.drawSquares();
    this.craterLayer = svgEl('g', { class: 'craters' }, this.svg);
    this.highlightLayer = svgEl('g', { class: 'highlights' }, this.svg);
    this.strikeLayer = svgEl('g', { class: 'strike' }, this.svg);
    this.glowLayer = svgEl('g', { class: 'glow' }, this.svg);
    this.drawLabels();
    this.floodLayer = svgEl('g', { class: 'flood' }, this.svg);
    this.pieceLayer = svgEl('g', { class: 'pieces' }, this.svg);
    this.darkLayer = svgEl('g', { class: 'dark' }, this.svg);
    this.hintLayer = svgEl('g', { class: 'hints' }, this.svg);
    this.fx = svgEl('g', { class: 'fx' }, this.svg);

    this.svg.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.svg.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.svg.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.svg.addEventListener('pointercancel', () => this.cancelDrag());
  }

  render(view: PlayerView): void {
    this.view = view;
    if (this.selected && !this.ownPieceOn(this.selected)) this.selected = null;
    if (view.result) this.selected = null;
    this.syncPieces(view.pieces);
    this.drawCraters(view.craters);
    this.drawStrike(view.effects.includes('strike'));
    this.drawDarkness(view.visible);
    this.drawGolf();
    if (view.result?.reason === 'urination') this.flood(true);
    this.drawHighlights();
  }

  /**
   * The finale: the board fills with yellow liquid, the pieces float and spin
   * slowly, and White's king sinks. It stays that way.
   */
  flood(animate: boolean): void {
    if (!this.flooded) {
      this.flooded = true;
      const water = svgEl('rect', { x: 0, y: 0, width: SIZE, height: SIZE, class: 'flood-water' }, this.floodLayer);
      if (animate) gsap.fromTo(water, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 3, ease: 'power1.out' });
    }
    let i = 0;
    for (const [id, el] of this.pieceEls) {
      const body = el.querySelector<SVGGElement>('.piece-body');
      if (!body) continue;
      const p = this.view?.pieces.find((x) => x.id === id);
      gsap.killTweensOf(body);
      const base = p?.inverted ? 180 : 0;
      if (p?.type === 'k' && p.color === 'w') {
        gsap.to(body, { y: 34, opacity: 0.3, rotation: base + 18, transformOrigin: '50% 50%', duration: 4, ease: 'sine.in' });
        continue;
      }
      const dir = i++ % 2 ? 1 : -1;
      gsap.to(body, {
        y: -7,
        rotation: base + 14 * dir,
        transformOrigin: '50% 50%',
        duration: 2.2 + (i % 3) * 0.5,
        delay: (i % 4) * 0.3,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }
  }

  // ---- hooks for cutscenes and the troller's panel -------------------------

  /** The layer under the pieces where the finale's liquid is drawn. */
  get liquidLayer(): SVGGElement {
    return this.floodLayer;
  }

  /** Board units per CSS pixel, and the board's place on the screen. */
  screenMetrics(): { rect: DOMRect; unitsPerPx: number } {
    const rect = this.svg.getBoundingClientRect();
    return { rect, unitsPerPx: rect.width > 0 ? SIZE / rect.width : 1 };
  }

  /** Top-left corner of a square in board coordinates. */
  squareXY(sq: Square): { x: number; y: number } {
    return this.xy(sq);
  }

  /** The positioned element of a piece (moves between squares). */
  pieceEl(id: PieceId): SVGGElement | undefined {
    return this.pieceEls.get(id);
  }

  /** The drawn body inside a piece element, for lifting, spinning or swapping art. */
  pieceBody(id: PieceId): SVGGElement | undefined {
    return this.pieceEls.get(id)?.querySelector<SVGGElement>('.piece-body') ?? undefined;
  }

  /** Put the strike costumes and banner on (or off) now, ahead of the next view. */
  showStrike(on: boolean): void {
    this.drawStrike(on);
  }

  /** Draw a piece the way `p` shows it (art, look, badge) ahead of the next view. */
  restyle(id: PieceId, p: Pick<ViewPiece, 'color' | 'type' | 'look' | 'badge'>): void {
    const body = this.pieceBody(id);
    if (!body) return;
    body.querySelector(':scope > image')?.setAttribute('href', pieceUrl(p.color, p.type));
    decorate(body, p);
  }

  /** Ignore all input (while a cutscene plays). */
  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) {
      this.cancelDrag();
      this.select(null);
    }
  }

  /** Enter (or with null, leave) square-picking mode. */
  setPickMode(mode: PickMode | null): void {
    this.pick = mode;
    this.cancelDrag();
    this.selected = null;
    this.drawHighlights();
  }

  // ---- geometry ---------------------------------------------------------

  private xy(sq: Square): { x: number; y: number } {
    const f = sq.charCodeAt(0) - 97;
    const r = Number(sq[1]) - 1;
    return this.orientation === 'w'
      ? { x: f * SQ, y: (7 - r) * SQ }
      : { x: (7 - f) * SQ, y: r * SQ };
  }

  private squareAtPoint(clientX: number, clientY: number): Square | null {
    const p = this.svgPoint(clientX, clientY);
    const col = Math.floor(p.x / SQ);
    const row = Math.floor(p.y / SQ);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = this.orientation === 'w' ? col : 7 - col;
    const r = this.orientation === 'w' ? 7 - row : row;
    return `${FILES[f]}${r + 1}` as Square;
  }

  private svgPoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * SIZE,
      y: ((clientY - rect.top) / rect.height) * SIZE,
    };
  }

  // ---- static drawing ---------------------------------------------------

  private drawDefs(): void {
    // Red radial glow behind a king in check. Every board defines the same
    // gradient, so a duplicate id on the page is harmless.
    const defs = svgEl('defs', {}, this.svg);
    const grad = svgEl('radialGradient', { id: 'check-gradient' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#ff0000', 'stop-opacity': 1 }, grad);
    svgEl('stop', { offset: '25%', 'stop-color': '#e70000', 'stop-opacity': 1 }, grad);
    svgEl('stop', { offset: '89%', 'stop-color': '#a90000', 'stop-opacity': 0 }, grad);
  }

  private drawSquares(): void {
    const g = svgEl('g', { class: 'squares' }, this.svg);
    for (let f = 0; f < 8; f++) {
      for (let r = 0; r < 8; r++) {
        const sq = `${FILES[f]}${r + 1}` as Square;
        const { x, y } = this.xy(sq);
        svgEl('rect', { x, y, width: SQ, height: SQ, fill: (f + r) % 2 === 0 ? DARK : LIGHT }, g);
      }
    }
  }

  private drawLabels(): void {
    const g = svgEl('g', { class: 'labels' }, this.svg);
    for (let i = 0; i < 8; i++) {
      // Rank numbers down the left edge, file letters along the bottom edge.
      const rank = this.orientation === 'w' ? 8 - i : i + 1;
      const rankText = svgEl('text', { x: 5, y: i * SQ + 20, class: 'coord' }, g);
      rankText.textContent = String(rank);
      rankText.setAttribute('fill', i % 2 === 0 ? DARK : LIGHT);

      const file = this.orientation === 'w' ? FILES[i]! : FILES[7 - i]!;
      const fileText = svgEl('text', { x: i * SQ + SQ - 5, y: SIZE - 6, class: 'coord', 'text-anchor': 'end' }, g);
      fileText.textContent = file;
      fileText.setAttribute('fill', i % 2 === 0 ? LIGHT : DARK);
    }
  }

  // ---- pieces -----------------------------------------------------------

  private syncPieces(pieces: readonly ViewPiece[]): void {
    // Pieces of the first render (or a reconnect) appear at once; later arrivals fade in.
    const fadeIn = this.pieceEls.size > 0;
    const seen = new Set<PieceId>();
    for (const p of pieces) {
      seen.add(p.id);
      const href = pieceUrl(p.color, p.type);
      let el = this.pieceEls.get(p.id);
      if (!el) {
        el = svgEl('g', { class: 'piece' }, this.pieceLayer);
        const body = svgEl('g', { class: 'piece-body' }, el);
        svgEl('image', { href, width: SQ, height: SQ }, body);
        el.dataset.square = p.square;
        this.pieceEls.set(p.id, el);
        gsap.set(el, this.xy(p.square));
        this.setInverted(body, p.inverted);
        decorate(body, p);
        if (fadeIn) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: MOVE_TIME });
        continue;
      }
      const body = el.querySelector<SVGGElement>('.piece-body')!;
      const img = body.querySelector<SVGImageElement>(':scope > image')!;
      if (img.getAttribute('href') !== href) img.setAttribute('href', href);
      // A cutscene may have moved or faded the body; the view decides how it looks now.
      if (this.flooded) continue; // the flood keeps them floating
      gsap.killTweensOf(body);
      gsap.set(body, { x: 0, y: 0, opacity: 1, scale: 1, scaleY: 1, skewX: 0 });
      this.setInverted(body, p.inverted);
      decorate(body, p);
      for (const part of body.querySelectorAll(':scope > .look, :scope > .badge')) gsap.set(part, { clearProps: 'all' });
      if (this.drag?.id === p.id) continue;
      if (el.dataset.square !== p.square) {
        el.dataset.square = p.square;
        this.pieceLayer.appendChild(el); // moving piece above the others
        gsap.to(el, { ...this.xy(p.square), duration: MOVE_TIME, ease: 'power2.out' });
      } else if (!gsap.isTweening(el)) {
        gsap.set(el, this.xy(p.square));
      }
    }
    // The mech is two squares wide: draw it beneath the pieces around it.
    for (const p of pieces) {
      const el = p.look === 'mech' ? this.pieceEls.get(p.id) : undefined;
      if (el && this.pieceLayer.firstChild !== el) this.pieceLayer.insertBefore(el, this.pieceLayer.firstChild);
    }
    for (const [id, el] of this.pieceEls) {
      if (seen.has(id)) continue;
      this.pieceEls.delete(id);
      gsap.killTweensOf(el);
      gsap.to(el, { opacity: 0, duration: MOVE_TIME, onComplete: () => el.remove() });
    }
  }

  private setInverted(body: SVGGElement, inverted: boolean): void {
    // transformOrigin is relative to the piece's own box (svgOrigin would be board-wide).
    gsap.set(body, { rotation: inverted ? 180 : 0, transformOrigin: '50% 50%' });
  }

  private drawCraters(craters: readonly Square[]): void {
    const key = craters.join(',');
    if (key === this.craterKey) return;
    this.craterKey = key;
    this.craterLayer.replaceChildren();
    for (const sq of craters) {
      const { x, y } = this.xy(sq);
      drawCrater(this.craterLayer, x, y, SQ);
    }
  }

  private drawStrike(on: boolean): void {
    const pieces = this.view?.pieces ?? [];
    const pawns = pieces.filter((p) => p.color === 'w' && p.type === 'p');
    const key = on ? pawns.map((p) => `${p.id}@${p.square}`).join(',') : '';
    if (key === this.strikeKey) return;
    this.strikeKey = key;
    for (const el of this.pieceEls.values()) el.querySelector('.strike-deco')?.remove();
    this.strikeLayer.replaceChildren();
    if (!on) return;
    const signs = strikeSigns(pieces);
    for (const p of pawns) {
      const el = this.pieceEls.get(p.id);
      if (el) drawPawnDecor(el, signs.get(p.id));
    }
    drawBanner(this.strikeLayer, this.xy(`a${bannerRank(pieces)}` as Square).y);
  }

  /** Lights Out: hidden squares go dark, the lit ones glow like candlelight. */
  private drawDarkness(visible: readonly Square[] | null): void {
    const key = visible ? visible.join(',') : '';
    if (key === this.darkKey) return;
    this.darkKey = key;
    this.glowLayer.replaceChildren();
    this.darkLayer.replaceChildren();
    if (!visible) return;
    for (let f = 0; f < 8; f++) {
      for (let r = 1; r <= 8; r++) {
        const sq = `${FILES[f]}${r}` as Square;
        const { x, y } = this.xy(sq);
        if (visible.includes(sq)) {
          svgEl('rect', { x, y, width: SQ, height: SQ, class: 'candle' }, this.glowLayer);
        } else {
          svgEl('rect', { x: x - 0.5, y: y - 0.5, width: SQ + 1, height: SQ + 1, class: 'darkness' }, this.darkLayer);
        }
      }
    }
  }

  /** Gold outline and club on the queens that can swing at the mech. */
  private drawGolf(): void {
    const golf = this.view?.golf ?? null;
    for (const el of this.pieceEls.values()) {
      const body = el.querySelector<SVGGElement>('.piece-body');
      const sq = el.dataset.square as Square;
      const hint = body?.querySelector(':scope > .golf-hint');
      if (golf?.queens.includes(sq)) {
        if (body) drawGolfHint(body);
      } else {
        hint?.remove();
      }
    }
  }

  private isGolfQueen(sq: Square | null): boolean {
    return sq !== null && (this.view?.golf?.queens.includes(sq) ?? false);
  }

  private shake(id: PieceId): void {
    const el = this.pieceEls.get(id);
    if (!el) return;
    const parts = [...el.querySelectorAll<SVGGElement>(':scope > .piece-body, :scope > .strike-deco')];
    gsap.fromTo(parts, { x: -5 }, { x: 5, duration: 0.06, repeat: 5, yoyo: true, ease: 'none', clearProps: 'x' });
  }

  private pieceOn(sq: Square): ViewPiece | undefined {
    return this.view?.pieces.find((p) => p.square === sq);
  }

  private ownPieceOn(sq: Square): ViewPiece | undefined {
    const p = this.pieceOn(sq);
    return p && this.view && p.color === this.view.you ? p : undefined;
  }

  /** Moves offered from a square: legal ones, plus ones the host will refuse with a line. */
  private movesFrom(sq: Square): ViewMove[] {
    const v = this.view;
    if (!v) return [];
    return [...v.legalMoves, ...v.refusedMoves].filter((m) => m.from === sq);
  }

  // ---- highlights -------------------------------------------------------

  private drawHighlights(): void {
    const view = this.view;
    this.highlightLayer.replaceChildren();
    this.hintLayer.replaceChildren();
    if (!view) return;

    const mark = (sq: Square, cls: string) => {
      const { x, y } = this.xy(sq);
      svgEl('rect', { x, y, width: SQ, height: SQ, class: cls }, this.highlightLayer);
    };
    for (const sq of view.lastAction) mark(sq, 'hl-last');
    if (this.selected) mark(this.selected, 'hl-selected');
    for (const sq of view.checks) {
      const { x, y } = this.xy(sq);
      svgEl('rect', { x, y, width: SQ, height: SQ, class: 'hl-check' }, this.highlightLayer);
    }
    if (this.pick) {
      for (const sq of this.pick.picked) mark(sq, 'pick-chosen');
      for (const sq of this.pick.targets) {
        const { x, y } = this.xy(sq);
        svgEl('rect', { x: x + 4, y: y + 4, width: SQ - 8, height: SQ - 8, rx: 8, class: 'pick-target' }, this.hintLayer);
      }
      return;
    }
    if (this.hover && this.drag?.moved) {
      const { x, y } = this.xy(this.hover);
      svgEl('rect', { x: x + 3, y: y + 3, width: SQ - 6, height: SQ - 6, class: 'hl-hover' }, this.hintLayer);
    }
    const golf = view.golf;
    if (golf && this.isGolfQueen(this.selected)) {
      const { x, y } = this.xy(golf.mech);
      const cx = x + SQ / 2;
      const cy = y + SQ / 2;
      for (const [r, cls] of [[40, 'golf-target'], [26, 'golf-target'], [10, 'golf-target-dot']] as const) {
        svgEl('circle', { cx, cy, r, class: cls }, this.hintLayer);
      }
    }
    if (this.selected) {
      const targets = new Set(this.movesFrom(this.selected).map((m) => m.to));
      for (const sq of targets) {
        const { x, y } = this.xy(sq);
        if (this.pieceOn(sq)) {
          svgEl('circle', { cx: x + SQ / 2, cy: y + SQ / 2, r: SQ / 2 - 5, class: 'hint-capture' }, this.hintLayer);
        } else {
          svgEl('circle', { cx: x + SQ / 2, cy: y + SQ / 2, r: SQ * 0.16, class: 'hint-move' }, this.hintLayer);
        }
      }
    }
  }

  private select(sq: Square | null): void {
    this.selected = sq;
    this.drawHighlights();
  }

  // ---- input ------------------------------------------------------------

  private onPointerDown(e: PointerEvent): void {
    if (!this.view || this.promoting || this.locked || e.button > 0) return;
    const sq = this.squareAtPoint(e.clientX, e.clientY);
    if (!sq) return;
    e.preventDefault();
    if (this.pick) {
      if (this.pick.targets.includes(sq)) this.pick.onPick(sq);
      return;
    }
    if (this.isGolfQueen(this.selected) && sq === this.view.golf?.mech) {
      this.select(null);
      this.callbacks.onGolf?.();
      return;
    }

    if (this.selected && this.selected !== sq && this.movesFrom(this.selected).some((m) => m.to === sq)) {
      void this.tryMove(this.selected, sq, false);
      return;
    }
    const own = this.view.result ? undefined : this.ownPieceOn(sq);
    if (!own) {
      this.select(null);
      return;
    }
    if (this.view.reactions.includes(sq)) {
      // A striking pawn: it shakes its sign and shows no moves.
      this.select(null);
      this.shake(own.id);
      this.callbacks.onPoke?.(sq);
      return;
    }
    const wasSelected = this.selected === sq;
    this.select(sq);
    this.drag = {
      pointerId: e.pointerId,
      from: sq,
      id: own.id,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      wasSelected,
    };
    this.svg.setPointerCapture(e.pointerId);
  }

  private onPointerMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD) return;
    const el = this.pieceEls.get(d.id);
    if (!el) return;
    if (!d.moved) {
      d.moved = true;
      gsap.killTweensOf(el);
      this.pieceLayer.appendChild(el);
      el.classList.add('dragging');
    }
    const p = this.svgPoint(e.clientX, e.clientY);
    gsap.set(el, { x: p.x - SQ / 2, y: p.y - SQ / 2 });
    const hover = this.squareAtPoint(e.clientX, e.clientY);
    if (hover !== this.hover) {
      this.hover = hover;
      this.drawHighlights();
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    this.hover = null;
    const el = this.pieceEls.get(d.id);
    el?.classList.remove('dragging');
    if (!d.moved) {
      if (d.wasSelected) this.select(null);
      return;
    }
    const target = this.squareAtPoint(e.clientX, e.clientY);
    if (target && this.isGolfQueen(d.from) && target === this.view?.golf?.mech) {
      // Dropped on the mech: swing. The queen goes back to her square.
      if (el) gsap.set(el, this.xy(d.from));
      this.select(null);
      this.callbacks.onGolf?.();
      return;
    }
    if (target && target !== d.from && this.movesFrom(d.from).some((m) => m.to === target)) {
      void this.tryMove(d.from, target, true);
    } else {
      if (el) gsap.set(el, this.xy(d.from));
      this.drawHighlights();
    }
  }

  private cancelDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.hover = null;
    const el = this.pieceEls.get(d.id);
    if (el) {
      el.classList.remove('dragging');
      gsap.set(el, this.xy(d.from));
    }
    this.drawHighlights();
  }

  private async tryMove(from: Square, to: Square, dropped: boolean): Promise<void> {
    const candidates = this.movesFrom(from).filter((m) => m.to === to);
    if (candidates.length === 0) return;
    const id = this.pieceOn(from)?.id;
    const el = id ? this.pieceEls.get(id) : undefined;
    // A dropped piece stays where it was dropped; the next view confirms or undoes it.
    if (el && dropped) {
      gsap.set(el, this.xy(to));
      el.dataset.square = to;
    }

    let move: ViewMove = { from, to };
    if (candidates.some((m) => m.promotion)) {
      const { x, y } = this.xy(to);
      this.promoting = true;
      const choice = await pickPromotion(this.el, this.view!.you, x / SQ, y === 0);
      this.promoting = false;
      if (!choice) {
        if (el) {
          gsap.set(el, this.xy(from));
          el.dataset.square = from;
        }
        this.select(null);
        return;
      }
      move = { from, to, promotion: choice };
    }
    this.select(null);
    this.callbacks.onMove(move);
  }
}
