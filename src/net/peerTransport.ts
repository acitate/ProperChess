import Peer from 'peerjs';
import type { DataConnection, PeerError, PeerJSOption } from 'peerjs';
import type { Message } from '../shared/protocol';
import type { Transport, TransportStatus } from './transport';

const CONNECT_OPTIONS = { reliable: true, serialization: 'json' } as const;

/** How long to wait before each retry, in ms. */
const RETRY_MS = 2000;

/** Give up on a connection attempt that has not opened after this long, in ms. */
const OPEN_TIMEOUT_MS = 15000;

/**
 * Options for every Peer: the signaling server from the build settings
 * (the public PeerJS server when unset) and, when configured, TURN relays
 * for players on networks that block direct connections.
 */
export async function peerOptions(): Promise<PeerJSOption> {
  const env = import.meta.env;
  const opts: PeerJSOption = { debug: 1 };
  if (env.VITE_PEER_HOST) {
    opts.host = env.VITE_PEER_HOST;
    opts.port = Number(env.VITE_PEER_PORT || 443);
    opts.path = env.VITE_PEER_PATH || '/';
    opts.secure = opts.port === 443;
  }
  const turnUrl = env.VITE_TURN_CREDENTIALS_URL;
  if (turnUrl) {
    try {
      const res = await fetch(turnUrl);
      const servers: unknown = await res.json();
      if (Array.isArray(servers) && servers.length > 0) {
        opts.config = {
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...(servers as RTCIceServer[])],
        };
      }
    } catch (err) {
      console.warn('Could not fetch TURN credentials; using STUN only.', err);
    }
  }
  return opts;
}

/** A Transport over one PeerJS data connection. */
export class ConnectionTransport implements Transport {
  private status: TransportStatus;
  private readonly messageHandlers: ((msg: unknown) => void)[] = [];
  private readonly statusHandlers: ((s: TransportStatus) => void)[] = [];

  constructor(private readonly conn: DataConnection) {
    this.status = conn.open ? 'open' : 'connecting';
    conn.on('open', () => this.setStatus('open'));
    conn.on('data', (data) => {
      for (const h of this.messageHandlers) h(data);
    });
    conn.on('close', () => this.setStatus('closed'));
    conn.on('error', (err) => {
      console.warn('Connection error', err);
      this.setStatus('error');
    });
  }

  send(msg: Message): void {
    if (this.status !== 'open') return;
    try {
      void this.conn.send(msg);
    } catch (err) {
      console.warn('Send failed', err);
    }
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
    this.conn.close();
    this.setStatus('closed');
  }

  private setStatus(s: TransportStatus): void {
    // 'closed' and 'error' are final.
    if (s === this.status || this.status === 'closed' || this.status === 'error') return;
    this.status = s;
    for (const h of this.statusHandlers) h(s);
  }
}

/** Whether the host can be reached through the signaling server. */
export type HostPeerStatus = 'connecting' | 'ready' | 'offline';

/**
 * The host's registration on the signaling server under a fixed id, so the
 * join link keeps working across reloads. Each incoming connection becomes a
 * Transport handed to `onConnection`.
 */
export class HostPeer {
  private peer: Peer | null = null;
  private destroyed = false;
  private retryTimer: number | undefined;
  private readonly statusHandlers: ((s: HostPeerStatus) => void)[] = [];

  constructor(
    readonly id: string,
    private readonly options: PeerJSOption,
    private readonly onConnection: (t: Transport) => void,
  ) {
    this.create();
    // Free the id right away on reload, so the reloaded page can take it again.
    window.addEventListener('pagehide', () => this.destroy());
  }

  onStatus(handler: (s: HostPeerStatus) => void): void {
    this.statusHandlers.push(handler);
  }

  destroy(): void {
    this.destroyed = true;
    window.clearTimeout(this.retryTimer);
    this.peer?.destroy();
  }

  private create(): void {
    this.emit('connecting');
    const peer = new Peer(this.id, this.options);
    this.peer = peer;
    peer.on('open', () => this.emit('ready'));
    peer.on('connection', (conn) => this.onConnection(new ConnectionTransport(conn)));
    peer.on('disconnected', () => {
      // Lost the signaling server. Open games keep their data channel; new
      // joins need the server, so reconnect.
      if (this.destroyed || peer.destroyed) return;
      this.emit('offline');
      this.retry(() => peer.reconnect());
    });
    peer.on('error', (err: PeerError<string>) => {
      if (this.destroyed) return;
      console.warn('Peer error', err.type, err);
      if (err.type === 'unavailable-id' || peer.destroyed) {
        // After a reload the server may still hold the old registration for
        // a moment. Start over with a new Peer under the same id.
        this.emit('offline');
        peer.destroy();
        this.retry(() => this.create());
      }
    });
  }

  private retry(fn: () => void): void {
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => {
      if (!this.destroyed) fn();
    }, RETRY_MS);
  }

  private emit(s: HostPeerStatus): void {
    for (const h of this.statusHandlers) h(s);
  }
}

/**
 * The guest's connection to the host. It keeps trying until it is closed:
 * while the host's tab reloads the host is briefly unreachable, and the
 * guest reconnects by itself. Each successful connection reports 'open'
 * again, which makes the guest say hello and get a fresh snapshot.
 */
export class GuestPeerTransport implements Transport {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private status: TransportStatus = 'connecting';
  private closed = false;
  private retryTimer: number | undefined;
  private readonly messageHandlers: ((msg: unknown) => void)[] = [];
  private readonly statusHandlers: ((s: TransportStatus) => void)[] = [];

  constructor(
    private readonly hostId: string,
    private readonly options: PeerJSOption,
  ) {
    this.createPeer();
    window.addEventListener('pagehide', () => this.close());
  }

  send(msg: Message): void {
    if (this.status !== 'open' || !this.conn) return;
    try {
      void this.conn.send(msg);
    } catch (err) {
      console.warn('Send failed', err);
    }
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
    if (this.closed) return;
    this.closed = true;
    window.clearTimeout(this.retryTimer);
    this.conn?.close();
    this.peer?.destroy();
    this.setStatus('closed');
  }

  private createPeer(): void {
    const peer = new Peer(this.options);
    this.peer = peer;
    peer.on('open', () => this.connect());
    peer.on('disconnected', () => {
      if (this.closed || peer.destroyed) return;
      // Signaling lost. An open data channel keeps working; reconnect to be
      // able to dial again if it drops.
      this.retryLater(() => peer.reconnect());
    });
    peer.on('error', (err: PeerError<string>) => {
      if (this.closed) return;
      if (err.type === 'peer-unavailable') {
        // The host is not registered right now (reloading, or gone). Keep dialing.
        this.setStatus('connecting');
        this.retryLater(() => this.connect());
        return;
      }
      console.warn('Peer error', err.type, err);
      if (peer.destroyed) {
        this.setStatus('connecting');
        this.retryLater(() => this.createPeer());
      }
    });
  }

  private connect(): void {
    const peer = this.peer;
    if (this.closed || !peer || peer.destroyed) return;
    if (peer.disconnected) {
      this.retryLater(() => peer.reconnect());
      return;
    }
    this.conn?.close();
    const conn = peer.connect(this.hostId, CONNECT_OPTIONS);
    this.conn = conn;
    const timeout = window.setTimeout(() => {
      // Signaling worked but no direct route was found (or the host is stuck): try again.
      if (this.conn === conn && !conn.open) {
        conn.close();
        lost();
      }
    }, OPEN_TIMEOUT_MS);
    conn.on('open', () => {
      window.clearTimeout(timeout);
      if (this.conn === conn) this.setStatus('open');
    });
    conn.on('data', (data) => {
      if (this.conn !== conn) return;
      for (const h of this.messageHandlers) h(data);
    });
    const lost = (): void => {
      window.clearTimeout(timeout);
      if (this.conn !== conn || this.closed) return;
      this.conn = null;
      this.setStatus('connecting');
      this.retryLater(() => this.connect());
    };
    conn.on('close', lost);
    conn.on('error', (err) => {
      console.warn('Connection error', err);
      lost();
    });
  }

  private retryLater(fn: () => void): void {
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => {
      if (!this.closed) fn();
    }, RETRY_MS);
  }

  private setStatus(s: TransportStatus): void {
    if (s === this.status) return;
    this.status = s;
    for (const h of this.statusHandlers) h(s);
  }
}
