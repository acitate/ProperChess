import {
  applyEvent,
  availableEvents,
  distinctEventsUsed,
  eventDef,
  isCompleteInput,
  nextTargets,
} from '../engine/events';
import type { EventOptions } from '../engine/events';
import { applyFinale, finaleAvailable } from '../engine/events/finale';
import { applyGolfSwing, applyMove, resign, startGame } from '../engine/game';
import { projectView } from '../engine/projection';
import { findMove, moveSet } from '../engine/rules';
import { createInitialState } from '../engine/state';
import type { GameState } from '../engine/state';
import { PROTOCOL_VERSION, parseGuestMessage } from '../shared/protocol';
import type { GuestMessage, HostMessage, RejectReason } from '../shared/protocol';
import type { ClipId } from '../shared/clips';
import { sequenceFallbackMs } from '../shared/clips';
import type { CutsceneDescriptor, EventId, ViewUpdate } from '../shared/events';
import type { Color, Square } from '../shared/types';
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

/**
 * How long past the narration's fallback length the host waits for the
 * guest to report the end of a cutscene before it stops waiting.
 */
const CUTSCENE_SLACK_MS = 15000;

/** What one commit shows each player besides the new view. */
interface CommitExtras {
  clips?: ClipId[];
  cutscene?: (viewer: Color) => CutsceneDescriptor;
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
  private readonly listeners = new Set<(u: ViewUpdate) => void>();
  /** The guest's cutscene the host waits for before accepting its moves. */
  private awaiting: { seq: number; until: number } | null = null;
  private readonly guestListeners = new Set<(connected: boolean) => void>();
  private readonly narrateListeners = new Set<(clips: ClipId[]) => void>();
  /** Reaction lines already played this turn (each plays at most once per turn). */
  private turnClips: { ply: number; clips: Set<ClipId> } = { ply: -1, clips: new Set() };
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

  /** Narration for the host's screen that comes without a new view. */
  onNarrate(cb: (clips: ClipId[]) => void): () => void {
    this.narrateListeners.add(cb);
    return () => this.narrateListeners.delete(cb);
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

  /** Subscribe to the host player's own updates. Called immediately with the current view. */
  onUpdate(cb: (u: ViewUpdate) => void): () => void {
    this.listeners.add(cb);
    cb({ view: this.viewFor(HOST_COLOR) });
    return () => this.listeners.delete(cb);
  }

  /** Subscribe to the host player's own view only. */
  onView(cb: (view: PlayerView) => void): () => void {
    return this.onUpdate((u) => cb(u.view));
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
    this.commit(out.state, out.cutscene ? { cutscene: out.cutscene } : { clips: out.clips });
    return true;
  }

  // ---- events (the troller's panel) -------------------------------------

  /** Events the troller may use right now. */
  availableEvents(): EventId[] {
    return this.started ? availableEvents(this.state) : [];
  }

  /** The prompt for each square the troller picks for this event. */
  eventSteps(id: EventId): readonly string[] {
    return eventDef(id)?.steps ?? [];
  }

  /** Squares the troller may pick next for an event. */
  eventTargets(id: EventId, picked: readonly Square[], opts: EventOptions = {}): Square[] {
    return this.started ? nextTargets(this.state, id, picked, opts) : [];
  }

  /** Whether the input picked so far is complete for this event. */
  isCompleteInput(id: EventId, picked: readonly Square[], opts: EventOptions = {}): boolean {
    return isCompleteInput(this.state, id, picked, opts);
  }

  /** Distinct event types used so far (for the finale threshold). */
  get eventsUsed(): number {
    return distinctEventsUsed(this.state);
  }

  /** Use an event in place of Black's move. Returns false if it was refused. */
  useEvent(id: EventId, input: readonly Square[], opts: EventOptions = {}): boolean {
    if (this.state.turn !== HOST_COLOR || !this.started) return false;
    const out = applyEvent(this.state, id, input, this.now(), opts);
    if (!out) return false;
    this.commit(out.state, { cutscene: out.cutscene });
    return true;
  }

  /** Whether the troller may end the game with the finale now. */
  finaleAvailable(): boolean {
    return this.started && finaleAvailable(this.state);
  }

  /** The finale threshold set in the lobby. */
  get finaleThreshold(): number {
    return this.state.settings.finaleThreshold;
  }

  /** End the game with the finale. Returns false if it is not available. */
  useFinale(): boolean {
    if (!this.finaleAvailable()) return false;
    const out = applyFinale(this.state, this.now());
    if (!out) return false;
    this.commit(out.state, { cutscene: out.cutscene });
    return true;
  }

  /** Development only: replace the game with another state, e.g. a test position. */
  loadState(state: GameState): void {
    this.state = startGame(state, this.now());
    this.started = true;
    this.awaiting = null;
    this.onChange(this.state);
    this.notifyHost({});
    if (this.guest?.open) this.send(this.guest.t, { type: 'snapshot', view: this.viewFor(GUEST_COLOR) });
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
    // A fresh connection has no cutscene to report.
    this.awaiting = null;
    if (!this.started) {
      this.state = startGame(this.state, this.now());
      this.started = true;
      this.onChange(this.state);
      this.notifyHost({});
    }
    this.send(t, { type: 'snapshot', view: this.viewFor(GUEST_COLOR) });
    this.notifyGuestStatus();
  }

  private handleGuestMessage(t: Transport, msg: Exclude<GuestMessage, { type: 'hello' }>): void {
    switch (msg.type) {
      case 'golfSwing': {
        if (this.state.result) return this.reject(t, 'game-over');
        if (this.state.turn !== GUEST_COLOR) return this.reject(t, 'not-your-turn');
        if (this.awaiting && this.now() < this.awaiting.until) return this.reject(t, 'busy');
        const out = applyGolfSwing(this.state, this.now());
        if (!out) return this.reject(t, 'illegal');
        this.commit(out.state, { cutscene: out.cutscene });
        return;
      }
      case 'poke': {
        // A striking pawn was selected: it refuses, once per turn out loud.
        const s = this.state;
        if (s.result || s.turn !== GUEST_COLOR || !moveSet(s).reactions.includes(msg.square)) return;
        if (!this.onceThisTurn('strike_click')) return;
        this.notifyNarrate(['strike_click']);
        this.send(t, { type: 'narrate', clips: ['strike_click'] });
        return;
      }
      case 'cutsceneDone':
        if (this.awaiting && msg.seq >= this.awaiting.seq) this.awaiting = null;
        return;
      case 'move': {
        if (this.state.result) return this.reject(t, 'game-over');
        if (this.state.turn !== GUEST_COLOR || !this.started) return this.reject(t, 'not-your-turn');
        if (this.awaiting && this.now() < this.awaiting.until) return this.reject(t, 'busy');
        const req: ViewMove = { from: msg.from, to: msg.to };
        if (msg.promotion) req.promotion = msg.promotion;
        const out = applyMove(this.state, req, this.now());
        if (!out) {
          // A capture during the Truce: refused, with a line both players hear.
          const refused = findMove(moveSet(this.state).refused, req);
          const clip = refused && this.onceThisTurn('truce_blocked') ? 'truce_blocked' : undefined;
          if (clip) this.notifyNarrate([clip]);
          return this.reject(t, 'illegal', clip);
        }
        this.commit(out.state, out.cutscene ? { cutscene: out.cutscene } : { clips: out.clips });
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

  private commit(next: GameState, extras: CommitExtras = {}): void {
    this.state = next;
    this.onChange(next);
    this.notifyHost(extras);
    if (!this.guest?.open) return;
    const msg: DistributiveOmit<HostMessage, 'v' | 'seq'> = { type: 'update', view: this.viewFor(GUEST_COLOR) };
    if (extras.clips?.length) msg.clips = extras.clips;
    const cutscene = extras.cutscene?.(GUEST_COLOR);
    if (cutscene) msg.cutscene = cutscene;
    const seq = this.send(this.guest.t, msg);
    if (cutscene) {
      this.awaiting = { seq, until: this.now() + sequenceFallbackMs(cutscene.clips) + CUTSCENE_SLACK_MS };
    }
  }

  private notifyGuestStatus(): void {
    const connected = this.guestConnected;
    for (const cb of this.guestListeners) cb(connected);
  }

  private closeLater(t: Transport): void {
    setTimeout(() => t.close(), this.refuseCloseMs);
  }

  private notifyHost(extras: CommitExtras): void {
    const u: ViewUpdate = { view: this.viewFor(HOST_COLOR) };
    if (extras.clips?.length) u.clips = extras.clips;
    const cutscene = extras.cutscene?.(HOST_COLOR);
    if (cutscene) u.cutscene = cutscene;
    for (const cb of this.listeners) cb(u);
  }

  private reject(t: Transport, reason: RejectReason, clip?: ClipId): void {
    this.send(t, clip ? { type: 'reject', reason, clip } : { type: 'reject', reason });
  }

  /** True the first time a line is asked for in the current turn. */
  private onceThisTurn(clip: ClipId): boolean {
    const ply = this.state.moveList.length;
    if (this.turnClips.ply !== ply) this.turnClips = { ply, clips: new Set() };
    if (this.turnClips.clips.has(clip)) return false;
    this.turnClips.clips.add(clip);
    return true;
  }

  private notifyNarrate(clips: ClipId[]): void {
    for (const cb of this.narrateListeners) cb(clips);
  }

  private send(t: Transport, msg: DistributiveOmit<HostMessage, 'v' | 'seq'>): number {
    const seq = ++this.seq;
    t.send({ ...msg, v: PROTOCOL_VERSION, seq } as HostMessage);
    return seq;
  }
}

/** Made-up ratings for the player cards. */
function randomPlayers(): Record<Color, PlayerInfo> {
  const r = () => 1100 + Math.floor(Math.random() * 400);
  return { w: { label: 'White', rating: r() }, b: { label: 'Black', rating: r() } };
}
