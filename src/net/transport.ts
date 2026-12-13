import type { Message } from '../shared/protocol';

export type TransportStatus = 'connecting' | 'open' | 'closed' | 'error';

/** One reliable, ordered message channel between host and guest. */
export interface Transport {
  send(msg: Message): void;
  onMessage(handler: (msg: unknown) => void): void;
  onStatus(handler: (s: TransportStatus) => void): void;
  close(): void;
}
