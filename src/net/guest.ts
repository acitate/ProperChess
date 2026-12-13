import { PROTOCOL_VERSION } from '../shared/protocol';
import type { GuestMessage, HostMessage, RejectReason } from '../shared/protocol';
import type { ClipId } from '../shared/clips';
import type { ViewUpdate } from '../shared/events';
import type { Square } from '../shared/types';
import type { PlayerView, ViewMove } from '../shared/view';
import { randomToken } from './ids';
import type { Transport, TransportStatus } from './transport';

/** An update as the guest receives it; `seq` is echoed in cutsceneDone. */
export interface GuestUpdate extends ViewUpdate {
  seq: number;
}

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
  private readonly updateListeners = new Set<(u: GuestUpdate) => void>();
  private readonly rejectListeners = new Set<(reason: RejectReason, clip?: ClipId) => void>();
  private readonly statusListeners = new Set<(s: GuestStatus) => void>();
  private readonly narrateListeners = new Set<(clips: ClipId[]) => void>();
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

  /** Every new view, with its cutscene or clips. Called at once with the current view, if any. */
  onUpdate(cb: (u: GuestUpdate) => void): () => void {
    this.updateListeners.add(cb);
    if (this.view) cb({ view: this.view, seq: this.lastSeq });
    return () => this.updateListeners.delete(cb);
  }

  onView(cb: (view: PlayerView) => void): () => void {
    return this.onUpdate((u) => cb(u.view));
  }

  onReject(cb: (reason: RejectReason, clip?: ClipId) => void): () => void {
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

  /** Swing at the mech with the queen. */
  golfSwing(): void {
    this.send({ type: 'golfSwing' });
  }

  /** The victim selected a reacting piece. */
  poke(square: Square): void {
    this.send({ type: 'poke', square });
  }

  /** Narration the host sends outside of an update. */
  onNarrate(cb: (clips: ClipId[]) => void): () => void {
    this.narrateListeners.add(cb);
    return () => this.narrateListeners.delete(cb);
  }

  /** Tell the host the cutscene of update `seq` has finished here. */
  cutsceneDone(seq: number): void {
    this.send({ type: 'cutsceneDone', seq });
  }

  private handle(msg: HostMessage): void {
    if (typeof msg !== 'object' || msg === null) return;
    if (msg.type !== 'snapshot' && msg.seq <= this.lastSeq) return;
    this.lastSeq = msg.seq;
    switch (msg.type) {
      case 'snapshot':
        this.setView({ view: msg.view, seq: msg.seq });
        return;
      case 'update': {
        const u: GuestUpdate = { view: msg.view, seq: msg.seq };
        if (msg.cutscene) u.cutscene = msg.cutscene;
        if (msg.clips) u.clips = msg.clips;
        this.setView(u);
        return;
      }
      case 'reject':
        if (msg.reason === 'version') return this.finish('outdated');
        for (const cb of this.rejectListeners) cb(msg.reason, msg.clip);
        // Re-show the last accepted view so a dropped piece snaps back.
        if (this.view) this.setView({ view: this.view, seq: msg.seq });
        return;
      case 'full':
        return this.finish('full');
      case 'narrate':
        for (const cb of this.narrateListeners) cb(msg.clips);
        return;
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

  private setView(u: GuestUpdate): void {
    this.view = u.view;
    for (const cb of this.updateListeners) cb(u);
  }

  private send(msg: DistributiveOmit<GuestMessage, 'v'>): void {
    this.t.send({ ...msg, v: PROTOCOL_VERSION } as GuestMessage);
  }
}
