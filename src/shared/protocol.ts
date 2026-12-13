import type { PromotionType } from './types';
import { isSquare } from './types';
import type { PlayerView, ViewMove } from './view';

/** Bumped whenever host and guest builds stop understanding each other. */
export const PROTOCOL_VERSION = 1;

export type RejectReason = 'version' | 'illegal' | 'not-your-turn' | 'game-over' | 'bad-message';

export type GuestMessage =
  | { type: 'hello'; v: number }
  | ({ type: 'move'; v: number } & ViewMove)
  | { type: 'resign'; v: number };

export type HostMessage =
  | { type: 'snapshot'; v: number; seq: number; view: PlayerView }
  | { type: 'update'; v: number; seq: number; view: PlayerView }
  | { type: 'reject'; v: number; seq: number; reason: RejectReason; clip?: string }
  | { type: 'full'; v: number; seq: number };

export type Message = GuestMessage | HostMessage;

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
    case 'resign':
      return { type: m.type, v: m.v };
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
