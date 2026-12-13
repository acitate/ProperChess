import type { Color } from '../shared/types';
import { otherColor } from '../shared/types';
import type { PlayerView, ViewMove } from '../shared/view';
import { Board } from './board';
import { htmlEl } from './dom';
import { MoveList } from './moveList';
import { PIECE_VALUE } from './pieces';
import { PlayerCard } from './playerCard';
import { ResultModal } from './resultModal';

export interface GameScreenHandlers {
  onMove(move: ViewMove): void;
  onResign(): void;
  /** When given, a "New game" button replaces Resign once the game is over. */
  onNewGame?(): void;
}

/**
 * One player's whole screen: board with player cards above and below, and a
 * side panel with the move list and resign button. Each player sees their own
 * side at the bottom.
 */
export class GameScreen {
  readonly el: HTMLDivElement;
  private readonly board: Board;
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

  constructor(
    private readonly you: Color,
    private readonly handlers: GameScreenHandlers,
  ) {
    this.el = htmlEl('div', 'game');
    const boardCol = htmlEl('div', 'board-col', this.el);
    this.topCard = new PlayerCard(otherColor(you));
    boardCol.appendChild(this.topCard.el);
    const boardWrap = htmlEl('div', 'board-wrap', boardCol);
    this.board = new Board(you, { onMove: (m) => this.handlers.onMove(m) });
    boardWrap.appendChild(this.board.el);
    this.modal = new ResultModal();
    boardWrap.appendChild(this.modal.el);
    this.bottomCard = new PlayerCard(you);
    boardCol.appendChild(this.bottomCard.el);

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

  render(view: PlayerView): void {
    this.view = view;
    this.receivedAt = performance.now();
    this.board.render(view);
    this.moveList.render(view.moveList);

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
