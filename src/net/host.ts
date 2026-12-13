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
  private guest: Transport | null = null;
  private started = false;
  private readonly now: () => number;
  private readonly listeners = new Set<(view: PlayerView) => void>();
  readonly players: Record<Color, PlayerInfo>;

  constructor(opts: HostOptions = {}) {
    this.state = opts.state ?? createInitialState();
    this.now = opts.now ?? (() => Date.now());
    this.players = opts.players ?? randomPlayers();
    this.started = this.state.repetition.length > 0;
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

  attachGuest(t: Transport): void {
    this.guest = t;
    t.onMessage((raw) => this.handleGuest(t, raw));
    t.onStatus((s) => {
      if ((s === 'closed' || s === 'error') && this.guest === t) this.guest = null;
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
    const msg = parseGuestMessage(raw);
    if (!msg) return this.reject(t, 'bad-message');
    if (msg.v !== PROTOCOL_VERSION) return this.reject(t, 'version');
    this.handleGuestMessage(t, msg);
  }

  private handleGuestMessage(t: Transport, msg: GuestMessage): void {
    switch (msg.type) {
      case 'hello':
        if (!this.started) {
          this.state = startGame(this.state, this.now());
          this.started = true;
          this.notifyHost();
        }
        this.send(t, { type: 'snapshot', view: this.viewFor(GUEST_COLOR) });
        return;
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
    this.notifyHost();
    if (this.guest) this.send(this.guest, { type: 'update', view: this.viewFor(GUEST_COLOR) });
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
