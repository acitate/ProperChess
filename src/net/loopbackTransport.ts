import type { Message } from '../shared/protocol';
import type { Transport, TransportStatus } from './transport';

/**
 * In-memory transport connecting a host and a guest inside one page (or one
 * test). Messages are delivered asynchronously and round-tripped through JSON,
 * like a real data channel, so non-serializable values show up as bugs.
 */
export class LoopbackTransport implements Transport {
  peer: LoopbackTransport | null = null;
  private status: TransportStatus = 'open';
  private messageHandlers: ((msg: unknown) => void)[] = [];
  private statusHandlers: ((s: TransportStatus) => void)[] = [];

  send(msg: Message): void {
    if (this.status !== 'open' || !this.peer) return;
    const copy: unknown = JSON.parse(JSON.stringify(msg));
    const peer = this.peer;
    queueMicrotask(() => peer.deliver(copy));
  }

  onMessage(handler: (msg: unknown) => void): void {
    this.messageHandlers.push(handler);
  }

  onStatus(handler: (s: TransportStatus) => void): void {
    this.statusHandlers.push(handler);
    const current = this.status;
    queueMicrotask(() => handler(current));
  }

  close(): void {
    if (this.status === 'closed') return;
    this.setStatus('closed');
    this.peer?.setStatus('closed');
  }

  private deliver(msg: unknown): void {
    if (this.status !== 'open') return;
    for (const h of this.messageHandlers) h(msg);
  }

  private setStatus(s: TransportStatus): void {
    this.status = s;
    for (const h of this.statusHandlers) h(s);
  }
}

export function createLoopbackPair(): [host: LoopbackTransport, guest: LoopbackTransport] {
  const a = new LoopbackTransport();
  const b = new LoopbackTransport();
  a.peer = b;
  b.peer = a;
  return [a, b];
}
