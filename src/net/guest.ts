import { PROTOCOL_VERSION } from '../shared/protocol';
import type { GuestMessage, HostMessage, RejectReason } from '../shared/protocol';
import type { PlayerView, ViewMove } from '../shared/view';
import { randomToken } from './ids';
import type { Transport, TransportStatus } from './transport';

/** Connection states the guest screen shows. `full` and `outdated` are final. */
export type GuestStatus = TransportStatus | 'full' | 'outdated';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * The guest's side of a session. It never runs the rules: it sends requests
 * and shows whatever view the host sends back.
 */
export class GuestSession {
  private view: PlayerView | null = null;
  private lastSeq = 0;
  private readonly viewListeners = new Set<(view: PlayerView) => void>();
  private readonly rejectListeners = new Set<(reason: RejectReason, clip?: string) => void>();
  private readonly statusListeners = new Set<(s: GuestStatus) => void>();
  private finished = false;

  /**
   * @param guestId stays the same across reloads of the guest's tab, so the
   *   host gives a reconnecting guest its seat back.
   */
  constructor(
    private readonly t: Transport,
    private readonly guestId: string = randomToken(16),
  ) {
    t.onMessage((raw) => this.handle(raw as HostMessage));
    t.onStatus((s) => {
      if (this.finished) return;
      if (s === 'open') this.send({ type: 'hello', guest: this.guestId });
      this.emitStatus(s);
    });
  }

  get currentView(): PlayerView | null {
    return this.view;
  }

  onView(cb: (view: PlayerView) => void): () => void {
    this.viewListeners.add(cb);
    if (this.view) cb(this.view);
    return () => this.viewListeners.delete(cb);
  }

  onReject(cb: (reason: RejectReason, clip?: string) => void): () => void {
    this.rejectListeners.add(cb);
    return () => this.rejectListeners.delete(cb);
  }

  onStatus(cb: (s: GuestStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  requestMove(req: ViewMove): void {
    this.send(req.promotion ? { type: 'move', ...req } : { type: 'move', from: req.from, to: req.to });
  }

  resign(): void {
    this.send({ type: 'resign' });
  }

  private handle(msg: HostMessage): void {
    if (typeof msg !== 'object' || msg === null) return;
    if (msg.type !== 'snapshot' && msg.seq <= this.lastSeq) return;
    this.lastSeq = msg.seq;
    switch (msg.type) {
      case 'snapshot':
      case 'update':
        this.setView(msg.view);
        return;
      case 'reject':
        if (msg.reason === 'version') return this.finish('outdated');
        for (const cb of this.rejectListeners) cb(msg.reason, msg.clip);
        // Re-show the last accepted view so a dropped piece snaps back.
        if (this.view) this.setView(this.view);
        return;
      case 'full':
        return this.finish('full');
    }
  }

  /** The host refused this guest for good: stop reconnecting and say why. */
  private finish(s: 'full' | 'outdated'): void {
    this.emitStatus(s);
    this.finished = true;
    this.t.close();
  }

  private emitStatus(s: GuestStatus): void {
    for (const cb of this.statusListeners) cb(s);
  }

  private setView(view: PlayerView): void {
    this.view = view;
    for (const cb of this.viewListeners) cb(view);
  }

  private send(msg: DistributiveOmit<GuestMessage, 'v'>): void {
    this.t.send({ ...msg, v: PROTOCOL_VERSION } as GuestMessage);
  }
}
