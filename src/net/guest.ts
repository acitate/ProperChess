import { PROTOCOL_VERSION } from '../shared/protocol';
import type { GuestMessage, HostMessage, RejectReason } from '../shared/protocol';
import type { PlayerView, ViewMove } from '../shared/view';
import type { Transport, TransportStatus } from './transport';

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
  private readonly statusListeners = new Set<(s: TransportStatus | 'full') => void>();

  constructor(private readonly t: Transport) {
    t.onMessage((raw) => this.handle(raw as HostMessage));
    t.onStatus((s) => {
      if (s === 'open') this.send({ type: 'hello' });
      for (const cb of this.statusListeners) cb(s);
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

  onStatus(cb: (s: TransportStatus | 'full') => void): () => void {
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
        for (const cb of this.rejectListeners) cb(msg.reason, msg.clip);
        // Re-show the last accepted view so a dropped piece snaps back.
        if (this.view) this.setView(this.view);
        return;
      case 'full':
        for (const cb of this.statusListeners) cb('full');
        return;
    }
  }

  private setView(view: PlayerView): void {
    this.view = view;
    for (const cb of this.viewListeners) cb(view);
  }

  private send(msg: DistributiveOmit<GuestMessage, 'v'>): void {
    this.t.send({ ...msg, v: PROTOCOL_VERSION } as GuestMessage);
  }
}
