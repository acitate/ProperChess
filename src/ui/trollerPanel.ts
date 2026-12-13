import type { EventOptions } from '../engine/events';
import type { HostSession } from '../net/host';
import { EVENT_NAMES } from '../shared/events';
import type { EventId } from '../shared/events';
import type { Square } from '../shared/types';
import { htmlEl } from './dom';
import type { GameScreen } from './gameScreen';

interface Picking {
  id: EventId;
  picked: Square[];
  opts: EventOptions;
}

/**
 * The troller's hidden event panel (host only), toggled with the backtick
 * key. It lists only the events usable right now; events that need targets
 * are picked on the board, one square per step.
 */
export class TrollerPanel {
  readonly el: HTMLDivElement;
  private open = false;
  private picking: Picking | null = null;

  constructor(
    private readonly session: HostSession,
    private readonly screen: GameScreen,
  ) {
    this.el = htmlEl('div', 'troller-panel hidden');
    document.body.appendChild(this.el);
    document.addEventListener('keydown', (e) => this.onKey(e));
    screen.onBusyChange(() => this.refresh());
  }

  toggle(): void {
    this.open = !this.open;
    if (!this.open) this.cancel();
    this.refresh();
  }

  /** Start using an event; `force` (debug panel) skips its conditions. */
  start(id: EventId, opts: EventOptions = {}): void {
    if (!this.canAct()) return;
    this.open = true;
    this.picking = { id, picked: [], opts };
    this.step();
  }

  /** Redraw after anything changed (a new view, a cutscene ending, ...). */
  refresh(): void {
    this.el.classList.toggle('hidden', !this.open);
    if (!this.open) return;
    this.el.replaceChildren();
    htmlEl('div', 'tp-title', this.el, 'Events');

    if (this.picking) {
      const steps = this.session.eventSteps(this.picking.id);
      htmlEl('div', 'tp-event', this.el, EVENT_NAMES[this.picking.id]);
      htmlEl('div', 'tp-prompt', this.el, steps[this.picking.picked.length] ?? '');
      const cancel = htmlEl('button', 'btn tp-cancel', this.el, 'Cancel');
      cancel.addEventListener('click', () => this.cancel());
      return;
    }
    if (!this.canAct()) {
      htmlEl('div', 'tp-note', this.el, 'Available on your turn.');
      return;
    }
    const ids = this.session.availableEvents();
    if (ids.length === 0) htmlEl('div', 'tp-note', this.el, 'No event is possible right now.');
    for (const id of ids) {
      const b = htmlEl('button', 'btn tp-item', this.el, EVENT_NAMES[id]);
      b.addEventListener('click', () => this.start(id));
    }
    if (this.session.finaleAvailable()) {
      // Always the last entry.
      const f = htmlEl('button', 'btn tp-item tp-finale', this.el, 'Finale: Urination');
      f.addEventListener('click', () => {
        this.open = false;
        this.session.useFinale();
        this.refresh();
      });
    }
    htmlEl(
      'div',
      'tp-note',
      this.el,
      `Event types used: ${this.session.eventsUsed} / ${this.session.finaleThreshold} for the finale`,
    );
  }

  private canAct(): boolean {
    const v = this.session.viewFor('b');
    return this.session.hasStarted && v.turn === 'b' && !v.result && !this.screen.busy;
  }

  private step(): void {
    const p = this.picking;
    if (!p) return;
    if (this.session.isCompleteInput(p.id, p.picked, p.opts)) {
      this.finish();
      return;
    }
    const targets = this.session.eventTargets(p.id, p.picked, p.opts);
    if (targets.length === 0) {
      this.cancel();
      return;
    }
    this.screen.board.setPickMode({
      targets,
      picked: p.picked,
      onPick: (sq) => {
        p.picked = [...p.picked, sq];
        this.step();
      },
    });
    this.refresh();
  }

  private finish(): void {
    const p = this.picking!;
    this.picking = null;
    this.screen.board.setPickMode(null);
    this.open = false;
    this.session.useEvent(p.id, p.picked, p.opts);
    this.refresh();
  }

  private cancel(): void {
    if (!this.picking) return;
    this.picking = null;
    this.screen.board.setPickMode(null);
    this.refresh();
  }

  private onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (e.key === '`' || e.code === 'Backquote') {
      e.preventDefault();
      this.toggle();
    } else if (e.key === 'Escape' && this.picking) {
      this.cancel();
    }
  }
}
