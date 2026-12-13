import { gsap } from 'gsap';
import type { Color, PieceId, Square } from '../shared/types';
import { FILES } from '../shared/types';
import type { PlayerView, ViewMove, ViewPiece } from '../shared/view';
import { htmlEl, svgEl } from './dom';
import { pieceUrl } from './pieces';
import { pickPromotion } from './promotion';

const SQ = 100;
const SIZE = SQ * 8;
const LIGHT = '#EBECD0';
const DARK = '#779556';
const MOVE_TIME = 0.15;
const DRAG_THRESHOLD = 4;

export interface BoardCallbacks {
  onMove(move: ViewMove): void;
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
  private readonly highlightLayer: SVGGElement;
  private readonly pieceLayer: SVGGElement;
  private readonly hintLayer: SVGGElement;
  private readonly pieceEls = new Map<PieceId, SVGGElement>();
  private view: PlayerView | null = null;
  private selected: Square | null = null;
  private hover: Square | null = null;
  private drag: DragState | null = null;
  private picking = false;

  constructor(
    private readonly orientation: Color,
    private readonly callbacks: BoardCallbacks,
  ) {
    this.el = htmlEl('div', 'board');
    this.svg = svgEl('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'board-svg' }, this.el);
    this.drawDefs();
    this.drawSquares();
    this.highlightLayer = svgEl('g', { class: 'highlights' }, this.svg);
    this.drawLabels();
    this.pieceLayer = svgEl('g', { class: 'pieces' }, this.svg);
    this.hintLayer = svgEl('g', { class: 'hints' }, this.svg);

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
        svgEl('image', { href, width: SQ, height: SQ }, el);
        el.dataset.square = p.square;
        this.pieceEls.set(p.id, el);
        gsap.set(el, this.xy(p.square));
        if (fadeIn) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: MOVE_TIME });
        continue;
      }
      const img = el.querySelector('image')!;
      if (img.getAttribute('href') !== href) img.setAttribute('href', href);
      if (this.drag?.id === p.id) continue;
      if (el.dataset.square !== p.square) {
        el.dataset.square = p.square;
        this.pieceLayer.appendChild(el); // moving piece above the others
        gsap.to(el, { ...this.xy(p.square), duration: MOVE_TIME, ease: 'power2.out' });
      } else if (!gsap.isTweening(el)) {
        gsap.set(el, this.xy(p.square));
      }
    }
    for (const [id, el] of this.pieceEls) {
      if (seen.has(id)) continue;
      this.pieceEls.delete(id);
      gsap.killTweensOf(el);
      gsap.to(el, { opacity: 0, duration: MOVE_TIME, onComplete: () => el.remove() });
    }
  }

  private pieceOn(sq: Square): ViewPiece | undefined {
    return this.view?.pieces.find((p) => p.square === sq);
  }

  private ownPieceOn(sq: Square): ViewPiece | undefined {
    const p = this.pieceOn(sq);
    return p && this.view && p.color === this.view.you ? p : undefined;
  }

  private movesFrom(sq: Square): ViewMove[] {
    return this.view?.legalMoves.filter((m) => m.from === sq) ?? [];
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
    if (view.check) {
      const { x, y } = this.xy(view.check);
      svgEl('rect', { x, y, width: SQ, height: SQ, class: 'hl-check' }, this.highlightLayer);
    }
    if (this.hover && this.drag?.moved) {
      const { x, y } = this.xy(this.hover);
      svgEl('rect', { x: x + 3, y: y + 3, width: SQ - 6, height: SQ - 6, class: 'hl-hover' }, this.hintLayer);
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
    if (!this.view || this.picking || e.button > 0) return;
    const sq = this.squareAtPoint(e.clientX, e.clientY);
    if (!sq) return;
    e.preventDefault();

    if (this.selected && this.selected !== sq && this.movesFrom(this.selected).some((m) => m.to === sq)) {
      void this.tryMove(this.selected, sq, false);
      return;
    }
    const own = this.view.result ? undefined : this.ownPieceOn(sq);
    if (!own) {
      this.select(null);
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
      this.picking = true;
      const choice = await pickPromotion(this.el, this.view!.you, x / SQ, y === 0);
      this.picking = false;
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
