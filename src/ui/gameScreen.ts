import { playCutscene } from '../cutscenes/player';
import type { ClipId } from '../shared/clips';
import type { ViewUpdate } from '../shared/events';
import type { Color, Square } from '../shared/types';
import { otherColor } from '../shared/types';
import type { PlayerView, ViewMove } from '../shared/view';
import { Board } from './board';
import { htmlEl } from './dom';
import { MoveList } from './moveList';
import { Effects } from './effects';
import { NarrationBar } from './narrationBar';
import { PIECE_VALUE } from './pieces';
import { PlayerCard } from './playerCard';
import { ResultModal } from './resultModal';
import { SectArea } from './sectArea';

export interface GameScreenHandlers {
  onMove(move: ViewMove): void;
  onResign(): void;
  /** When given, a "New game" button replaces Resign once the game is over. */
  onNewGame?(): void;
  /** A reacting piece was selected (striking pawn). */
  onPoke?(sq: Square): void;
  /** The victim swings at the mech. */
  onGolf?(): void;
}

export interface GameScreenOptions {
  /** Play narration audio (off for the second screen of local mode). */
  audio?: boolean;
}

interface QueuedUpdate {
  update: ViewUpdate;
  onCutsceneDone?: () => void;
}

/**
 * One player's whole screen: board with player cards above and below, and a
 * side panel with the move list and resign button. Each player sees their own
 * side at the bottom.
 */
export class GameScreen {
  readonly el: HTMLDivElement;
  readonly board: Board;
  readonly narration: NarrationBar;
  private readonly effects: Effects;
  private readonly sect = new SectArea();
  private readonly topCard: PlayerCard;
  private readonly bottomCard: PlayerCard;
  private readonly moveList: MoveList;
  private readonly modal: ResultModal;
  private readonly resignBtn: HTMLButtonElement;
  private readonly newGameBtn: HTMLButtonElement | null = null;
  private readonly notice: HTMLDivElement;
  private view: PlayerView | null = null;
  private receivedAt = 0;
  private timer: number;
  private resignArmed: number | null = null;
  private shownResult = false;
  private readonly queue: QueuedUpdate[] = [];
  private playing = false;
  private busyNow = false;
  private readonly busyListeners = new Set<(busy: boolean) => void>();

  constructor(
    private readonly you: Color,
    private readonly handlers: GameScreenHandlers,
    options: GameScreenOptions = {},
  ) {
    this.el = htmlEl('div', 'game');
    const boardCol = htmlEl('div', 'board-col', this.el);
    this.topCard = new PlayerCard(otherColor(you));
    boardCol.appendChild(this.topCard.el);
    const boardWrap = htmlEl('div', 'board-wrap', boardCol);
    this.board = new Board(you, {
      onMove: (m) => this.handlers.onMove(m),
      onPoke: (sq) => this.handlers.onPoke?.(sq),
      onGolf: () => this.handlers.onGolf?.(),
    });
    boardWrap.appendChild(this.board.el);
    this.effects = new Effects(this.el, boardWrap, this.board, options.audio ?? true);
    boardWrap.appendChild(this.sect.el);
    this.modal = new ResultModal();
    boardWrap.appendChild(this.modal.el);
    this.bottomCard = new PlayerCard(you);
    boardCol.appendChild(this.bottomCard.el);
    this.narration = new NarrationBar(options.audio ?? true);
    boardCol.appendChild(this.narration.el);

    const side = htmlEl('div', 'side-panel', this.el);
    this.notice = htmlEl('div', 'notice hidden', side);
    htmlEl('div', 'side-title', side, 'Moves');
    this.moveList = new MoveList();
    side.appendChild(this.moveList.el);
    const actions = htmlEl('div', 'side-actions', side);
    this.resignBtn = htmlEl('button', 'btn resign', actions, 'Resign');
    this.resignBtn.addEventListener('click', () => this.onResignClick());
    const onNewGame = handlers.onNewGame;
    if (onNewGame) {
      this.newGameBtn = htmlEl('button', 'btn primary hidden', actions, 'New game');
      this.newGameBtn.addEventListener('click', () => onNewGame());
    }

    this.timer = window.setInterval(() => this.updateClocks(), 100);
  }

  /**
   * Show an update. Updates play in order: one with a cutscene holds the
   * ones after it until its animation is over, and input stays locked
   * until its narration is over too.
   */
  push(update: ViewUpdate, onCutsceneDone?: () => void): void {
    this.queue.push(onCutsceneDone ? { update, onCutsceneDone } : { update });
    if (!this.playing) void this.drain();
  }

  /** True while a cutscene plays. */
  get busy(): boolean {
    return this.busyNow;
  }

  onBusyChange(cb: (busy: boolean) => void): void {
    this.busyListeners.add(cb);
  }

  /** Play narration that isn't tied to a new view (e.g. a refused move). */
  narrate(clips: readonly ClipId[]): void {
    void this.narration.say(clips);
  }

  private async drain(): Promise<void> {
    this.playing = true;
    while (this.queue.length > 0) {
      const { update, onCutsceneDone } = this.queue.shift()!;
      if (!update.cutscene) {
        this.render(update.view);
        if (update.clips?.length) this.narrate(update.clips);
        continue;
      }
      this.setBusy(true);
      const stage = { board: this.board, effects: this.effects, nextView: update.view };
      await playCutscene(update.cutscene, stage, this.narration, () =>
        this.render(update.view),
      );
      onCutsceneDone?.();
    }
    this.playing = false;
    this.setBusy(false);
  }

  private setBusy(busy: boolean): void {
    if (busy === this.busyNow) return;
    this.busyNow = busy;
    this.board.setLocked(busy);
    for (const cb of this.busyListeners) cb(busy);
  }

  render(view: PlayerView): void {
    this.view = view;
    this.receivedAt = performance.now();
    this.board.render(view);
    this.effects.update(view);
    this.sect.update(view.sect);
    this.moveList.render(view.moveList, view.result);

    const you = this.you;
    const opp = otherColor(you);
    this.bottomCard.setInfo(view.players[you]);
    this.topCard.setInfo(view.players[opp]);
    const material = (c: Color) =>
      view.pieces.filter((p) => p.color === c).reduce((sum, p) => sum + PIECE_VALUE[p.type], 0);
    const lead = material(you) - material(opp);
    this.bottomCard.setCaptured(view.missing[opp], lead);
    this.topCard.setCaptured(view.missing[you], -lead);
    this.updateClocks();

    this.resignBtn.disabled = view.result !== null;
    if (this.newGameBtn) {
      this.newGameBtn.classList.toggle('hidden', view.result === null);
      this.resignBtn.classList.toggle('hidden', view.result !== null);
    }
    if (view.result && !this.shownResult) {
      this.shownResult = true;
      this.modal.show(view.result, you, view.players);
    }
  }

  /** Show a message (or any element) above the move list; null hides it. */
  setNotice(content: string | HTMLElement | null, tone: 'info' | 'warn' = 'info'): void {
    this.notice.replaceChildren();
    this.notice.classList.toggle('hidden', content === null);
    this.notice.classList.toggle('warn', tone === 'warn');
    if (content !== null) this.notice.append(content);
  }

  destroy(): void {
    this.narration.stop();
    this.effects.destroy();
    window.clearInterval(this.timer);
    this.el.remove();
  }

  private updateClocks(): void {
    const v = this.view;
    if (!v) return;
    const elapsed = performance.now() - this.receivedAt;
    const ms = (c: Color) => v.clocks.remaining[c] - (v.clocks.running === c ? elapsed : 0);
    this.bottomCard.setClock(ms(this.you), v.clocks.running === this.you);
    this.topCard.setClock(ms(otherColor(this.you)), v.clocks.running === otherColor(this.you));
  }

  private onResignClick(): void {
    if (this.resignArmed !== null) {
      window.clearTimeout(this.resignArmed);
      this.resignArmed = null;
      this.resignBtn.textContent = 'Resign';
      this.resignBtn.classList.remove('armed');
      this.handlers.onResign();
      return;
    }
    this.resignBtn.textContent = 'Confirm resign';
    this.resignBtn.classList.add('armed');
    this.resignArmed = window.setTimeout(() => {
      this.resignArmed = null;
      this.resignBtn.textContent = 'Resign';
      this.resignBtn.classList.remove('armed');
    }, 3000);
  }
}
