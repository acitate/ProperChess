import type { ClipId } from './clips';
import type { CutsceneDescriptor } from './events';
import type { PromotionType, Square } from './types';
import { isSquare } from './types';
import type { PlayerView, ViewMove } from './view';

/** Bumped whenever host and guest builds stop understanding each other. */
export const PROTOCOL_VERSION = 1;

export type RejectReason =
  | 'version'
  | 'illegal'
  | 'not-your-turn'
  | 'game-over'
  | 'bad-message'
  /** A cutscene is still playing. */
  | 'busy';

export type GuestMessage =
  | { type: 'hello'; v: number; guest: string }
  | ({ type: 'move'; v: number } & ViewMove)
  | { type: 'resign'; v: number }
  /** The victim swings at the mech with the queen. */
  | { type: 'golfSwing'; v: number }
  /** The victim selected a piece that reacts (a striking pawn). */
  | { type: 'poke'; v: number; square: Square }
  /** The guest finished the cutscene of the update with this seq. */
  | { type: 'cutsceneDone'; v: number; seq: number };

export type HostMessage =
  | { type: 'snapshot'; v: number; seq: number; view: PlayerView }
  | {
      type: 'update';
      v: number;
      seq: number;
      view: PlayerView;
      cutscene?: CutsceneDescriptor;
      clips?: ClipId[];
    }
  | { type: 'reject'; v: number; seq: number; reason: RejectReason; clip?: ClipId }
  | { type: 'full'; v: number; seq: number }
  /** Narration not tied to a new view (a reaction to a poke). */
  | { type: 'narrate'; v: number; seq: number; clips: ClipId[] };

export type Message = GuestMessage | HostMessage;

/**
 * A random id the guest keeps for its browser tab, so a reloaded guest is
 * recognized as the same player rather than a second one.
 */
export function isGuestId(x: unknown): x is string {
  return typeof x === 'string' && /^[a-z0-9]{8,32}$/.test(x);
}

const PROMOTIONS: readonly PromotionType[] = ['n', 'b', 'r', 'q'];

/**
 * Validate a message received from the guest. The guest's browser is not
 * trusted: anything malformed is turned into null.
 */
export function parseGuestMessage(raw: unknown): GuestMessage | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.v !== 'number') return null;
  switch (m.type) {
    case 'hello':
      if (!isGuestId(m.guest)) return null;
      return { type: 'hello', v: m.v, guest: m.guest };
    case 'resign':
      return { type: 'resign', v: m.v };
    case 'golfSwing':
      return { type: 'golfSwing', v: m.v };
    case 'poke':
      if (!isSquare(m.square)) return null;
      return { type: 'poke', v: m.v, square: m.square };
    case 'cutsceneDone':
      if (typeof m.seq !== 'number' || !Number.isInteger(m.seq)) return null;
      return { type: 'cutsceneDone', v: m.v, seq: m.seq };
    case 'move': {
      if (!isSquare(m.from) || !isSquare(m.to)) return null;
      const msg: GuestMessage = { type: 'move', v: m.v, from: m.from, to: m.to };
      if (m.promotion !== undefined) {
        if (!PROMOTIONS.includes(m.promotion as PromotionType)) return null;
        msg.promotion = m.promotion as PromotionType;
      }
      return msg;
    }
    default:
      return null;
  }
}
