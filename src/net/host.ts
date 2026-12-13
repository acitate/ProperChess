import { applyMove, resign, startGame } from '../engine/game';
import { projectView } from '../engine/projection';
import { createInitialState } from '../engine/state';
import type { GameState } from '../engine/state';
import { PROTOCOL_VERSION, parseGuestMessage } from '../shared/protocol';
import type { GuestMessage, HostMessage, RejectReason } from '../shared/protocol';
import type { Color } from '../shared/types';
import type { PlayerInfo, PlayerView, ViewMove } from '../shared/view';
import type { Transport } from './transport';

/** The host plays Black; the guest plays White. */
export const HOST_COLOR: Color = 'b';
export const GUEST_COLOR: Color = 'w';

export interface HostOptions {
  state?: GameState;
  now?: () => number;
  players?: Record<Color, PlayerInfo>;
  /** Called after every change to the state, e.g. to save it. */
  onChange?: (state: GameState) => void;
  /** How long to wait before closing a refused connection, so the refusal arrives first. */
  refuseCloseMs?: number;
}

/** A guest connection that has said hello and plays White. */
interface BoundGuest {
  t: Transport;
  id: string;
  open: boolean;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * The authoritative game session in the host's browser. It owns the full
 * state, validates every action from either side, and sends each player
 * only its own view.
 */
export class HostSession {
  private state: GameState;
  private seq = 0;
  private guest: BoundGuest | null = null;
  private started = false;
  private readonly now: () => number;
  private readonly onChange: (state: GameState) => void;
  private readonly refuseCloseMs: number;
  private readonly listeners = new Set<(view: PlayerView) => void>();
  private readonly guestListeners = new Set<(connected: boolean) => void>();
  readonly players: Record<Color, PlayerInfo>;

  constructor(opts: HostOptions = {}) {
    this.state = opts.state ?? createInitialState();
    this.now = opts.now ?? (() => Date.now());
    this.players = opts.players ?? randomPlayers();
    this.onChange = opts.onChange ?? (() => {});
    this.refuseCloseMs = opts.refuseCloseMs ?? 1000;
    this.started = this.state.repetition.length > 0;
  }

  /** True once a guest has said hello and the clocks have started. */
  get hasStarted(): boolean {
    return this.started;
  }

  get guestConnected(): boolean {
    return this.guest?.open ?? false;
  }

  /** Subscribe to the guest connecting and disconnecting. */
  onGuestStatus(cb: (connected: boolean) => void): () => void {
    this.guestListeners.add(cb);
    return () => this.guestListeners.delete(cb);
  }

  /** Current full state (host side only). */
  get gameState(): GameState {
    return this.state;
  }

  /** Subscribe to the host player's own view. Called immediately with the current one. */
  onView(cb: (view: PlayerView) => void): () => void {
    this.listeners.add(cb);
    cb(this.viewFor(HOST_COLOR));
    return () => this.listeners.delete(cb);
  }

  viewFor(color: Color): PlayerView {
    return projectView(this.state, color, this.now(), this.players);
  }

  /**
   * Hand a new incoming connection to the session. It plays White once it
   * says hello, unless another guest is already connected.
   */
  attachGuest(t: Transport): void {
    t.onMessage((raw) => this.handleGuest(t, raw));
    t.onStatus((s) => {
      if ((s === 'closed' || s === 'error') && this.guest?.t === t && this.guest.open) {
        this.guest.open = false;
        this.notifyGuestStatus();
      }
    });
  }

  /** The host player's own move. Returns false if it was refused. */
  move(req: ViewMove): boolean {
    if (this.state.turn !== HOST_COLOR || !this.started) return false;
    const out = applyMove(this.state, req, this.now());
    if (!out) return false;
    this.commit(out.state);
    return true;
  }

  resign(): boolean {
    const next = resign(this.state, HOST_COLOR, this.now());
    if (!next) return false;
    this.commit(next);
    return true;
  }

  private handleGuest(t: Transport, raw: unknown): void {
    // Check the version before the shape: other versions may shape messages differently.
    const v = typeof raw === 'object' && raw !== null ? (raw as { v?: unknown }).v : undefined;
    if (typeof v === 'number' && v !== PROTOCOL_VERSION) {
      this.reject(t, 'version');
      return this.closeLater(t);
    }
    const msg = parseGuestMessage(raw);
    if (!msg) return this.reject(t, 'bad-message');
    if (msg.type === 'hello') return this.hello(t, msg.guest);
    // Only the bound guest's connection may act.
    if (this.guest?.t !== t) return this.reject(t, 'bad-message');
    this.handleGuestMessage(t, msg);
  }

  private hello(t: Transport, id: string): void {
    const current = this.guest;
    // A different player while the current one is still connected: refuse.
    // The same player (a reload) or anyone after a disconnect takes the seat.
    if (current && current.t !== t && current.open && current.id !== id) {
      this.send(t, { type: 'full' });
      return this.closeLater(t);
    }
    if (current && current.t !== t) current.t.close();
    this.guest = { t, id, open: true };
    if (!this.started) {
      this.state = startGame(this.state, this.now());
      this.started = true;
      this.onChange(this.state);
      this.notifyHost();
    }
    this.send(t, { type: 'snapshot', view: this.viewFor(GUEST_COLOR) });
    this.notifyGuestStatus();
  }

  private handleGuestMessage(t: Transport, msg: Exclude<GuestMessage, { type: 'hello' }>): void {
    switch (msg.type) {
      case 'move': {
        if (this.state.result) return this.reject(t, 'game-over');
        if (this.state.turn !== GUEST_COLOR || !this.started) return this.reject(t, 'not-your-turn');
        const req: ViewMove = { from: msg.from, to: msg.to };
        if (msg.promotion) req.promotion = msg.promotion;
        const out = applyMove(this.state, req, this.now());
        if (!out) return this.reject(t, 'illegal');
        this.commit(out.state);
        return;
      }
      case 'resign': {
        const next = resign(this.state, GUEST_COLOR, this.now());
        if (!next) return this.reject(t, 'game-over');
        this.commit(next);
        return;
      }
    }
  }

  private commit(next: GameState): void {
    this.state = next;
    this.onChange(next);
    this.notifyHost();
    if (this.guest?.open) this.send(this.guest.t, { type: 'update', view: this.viewFor(GUEST_COLOR) });
  }

  private notifyGuestStatus(): void {
    const connected = this.guestConnected;
    for (const cb of this.guestListeners) cb(connected);
  }

  private closeLater(t: Transport): void {
    setTimeout(() => t.close(), this.refuseCloseMs);
  }

  private notifyHost(): void {
    const view = this.viewFor(HOST_COLOR);
    for (const cb of this.listeners) cb(view);
  }

  private reject(t: Transport, reason: RejectReason): void {
    this.send(t, { type: 'reject', reason });
  }

  private send(t: Transport, msg: DistributiveOmit<HostMessage, 'v' | 'seq'>): void {
    t.send({ ...msg, v: PROTOCOL_VERSION, seq: ++this.seq } as HostMessage);
  }
}

/** Made-up ratings for the player cards. */
function randomPlayers(): Record<Color, PlayerInfo> {
  const r = () => 1100 + Math.floor(Math.random() * 400);
  return { w: { label: 'White', rating: r() }, b: { label: 'Black', rating: r() } };
}
