import { describe, expect, it } from 'vitest';
import { clearHostGame, loadHostGame, saveHostGame } from '../../src/engine/persistence';
import { createInitialState } from '../../src/engine/state';
import { GuestSession } from '../../src/net/guest';
import type { GuestStatus } from '../../src/net/guest';
import { HostSession } from '../../src/net/host';
import { isHostPeerId, newHostPeerId, randomToken } from '../../src/net/ids';
import { createLoopbackPair } from '../../src/net/loopbackTransport';
import type { LoopbackTransport } from '../../src/net/loopbackTransport';
import { PROTOCOL_VERSION } from '../../src/shared/protocol';
import type { HostMessage, RejectReason } from '../../src/shared/protocol';
import { HOST_SAVE_KEY } from '../../src/shared/storageKeys';
import type { Square } from '../../src/shared/types';

const flush = () => new Promise((r) => setTimeout(r, 0));

const PLAYERS = { w: { label: 'White', rating: 1200 }, b: { label: 'Black', rating: 1300 } };

function makeHost(opts: ConstructorParameters<typeof HostSession>[0] = {}) {
  return new HostSession({ players: PLAYERS, refuseCloseMs: 0, ...opts });
}

/** Connect a new guest (a new browser tab, or a reloaded one) to the host. */
function connect(host: HostSession, guestId: string) {
  const [ht, gt] = createLoopbackPair();
  host.attachGuest(ht);
  const guest = new GuestSession(gt, guestId);
  const statuses: GuestStatus[] = [];
  const rejects: RejectReason[] = [];
  guest.onStatus((s) => statuses.push(s));
  guest.onReject((r) => rejects.push(r));
  return { guest, ht, gt, statuses, rejects };
}

const mv = (from: string, to: string) => ({ from: from as Square, to: to as Square });

class MemoryStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

describe('one guest per game', () => {
  it('refuses a second player while the first is connected', async () => {
    const host = makeHost();
    const a = connect(host, 'aaaaaaaa');
    await flush();
    const b = connect(host, 'bbbbbbbb');
    await flush();
    await flush();
    expect(b.statuses).toContain('full');
    expect(b.guest.currentView).toBeNull();
    // The first guest still plays.
    a.guest.requestMove(mv('e2', 'e4'));
    await flush();
    expect(host.gameState.turn).toBe('b');
    expect(a.statuses).not.toContain('full');
  });

  it('ignores moves from a connection that never said hello', async () => {
    const host = makeHost();
    connect(host, 'aaaaaaaa');
    await flush();
    const [ht, gt] = createLoopbackPair();
    host.attachGuest(ht);
    const got: HostMessage[] = [];
    gt.onMessage((m) => got.push(m as HostMessage));
    gt.send({ type: 'move', v: PROTOCOL_VERSION, from: 'e2', to: 'e4' });
    await flush();
    expect(host.gameState.turn).toBe('w');
    expect(got.map((m) => m.type === 'reject' && m.reason)).toEqual(['bad-message']);
  });

  it('tells a guest on another version and stops it', async () => {
    const host = makeHost();
    const [ht, gt] = createLoopbackPair();
    host.attachGuest(ht);
    const got: HostMessage[] = [];
    gt.onMessage((m) => got.push(m as HostMessage));
    gt.send({ type: 'hello', v: PROTOCOL_VERSION + 1 } as never);
    await flush();
    expect(got.map((m) => m.type === 'reject' && m.reason)).toEqual(['version']);
    expect(host.hasStarted).toBe(false);

    // The guest session itself shows it as final and closes.
    const g = connectRaw(host);
    g.hostEnd.send({ type: 'reject', v: PROTOCOL_VERSION, seq: 99, reason: 'version' });
    await flush();
    expect(g.statuses).toContain('outdated');
  });
});

/** A guest whose host end is driven by hand. */
function connectRaw(host: HostSession) {
  void host;
  const [hostEnd, gt] = createLoopbackPair();
  const guest = new GuestSession(gt, 'cccccccc');
  const statuses: GuestStatus[] = [];
  guest.onStatus((s) => statuses.push(s));
  return { guest, hostEnd: hostEnd as LoopbackTransport, statuses };
}

describe('reconnecting', () => {
  it('gives a reloaded guest the current position', async () => {
    const host = makeHost();
    const a = connect(host, 'aaaaaaaa');
    await flush();
    a.guest.requestMove(mv('e2', 'e4'));
    await flush();
    host.move(mv('e7', 'e5'));
    await flush();
    a.gt.close(); // the tab reloads
    await flush();
    expect(host.guestConnected).toBe(false);

    const again = connect(host, 'aaaaaaaa');
    await flush();
    const v = again.guest.currentView!;
    expect(v.moveList.map((e) => e.text)).toEqual(['e4', 'e5']);
    expect(v.legalMoves.length).toBeGreaterThan(0);
    expect(host.guestConnected).toBe(true);
    again.guest.requestMove(mv('g1', 'f3'));
    await flush();
    expect(host.gameState.moveList.at(-1)!.text).toBe('Nf3');
  });

  it('lets the same guest take over before the old connection is noticed as closed', async () => {
    const host = makeHost();
    const a = connect(host, 'aaaaaaaa');
    await flush();
    const again = connect(host, 'aaaaaaaa');
    await flush();
    expect(again.statuses).not.toContain('full');
    expect(again.guest.currentView).not.toBeNull();
    await flush();
    expect(a.statuses).toContain('closed');
    // Only the new connection may move.
    again.guest.requestMove(mv('d2', 'd4'));
    await flush();
    expect(host.gameState.moveList.map((e) => e.text)).toEqual(['d4']);
  });

  it('gives the seat to someone else once the guest is gone', async () => {
    const host = makeHost();
    const a = connect(host, 'aaaaaaaa');
    await flush();
    a.gt.close();
    await flush();
    const b = connect(host, 'bbbbbbbb');
    await flush();
    expect(b.statuses).not.toContain('full');
    expect(b.guest.currentView).not.toBeNull();
  });

  it('reports the guest connecting and leaving to the host', async () => {
    const host = makeHost();
    const seen: boolean[] = [];
    host.onGuestStatus((c) => seen.push(c));
    const a = connect(host, 'aaaaaaaa');
    await flush();
    a.gt.close();
    await flush();
    expect(seen).toEqual([true, false]);
  });

  it('accepts a snapshot after the host reloads and its numbering restarts', async () => {
    const g = connectRaw(makeHost());
    const view = makeHost().viewFor('w');
    const views: number[] = [];
    g.guest.onView((v) => views.push(v.moveList.length));
    g.hostEnd.send({ type: 'update', v: PROTOCOL_VERSION, seq: 10, view });
    g.hostEnd.send({ type: 'update', v: PROTOCOL_VERSION, seq: 9, view }); // stale: ignored
    g.hostEnd.send({ type: 'snapshot', v: PROTOCOL_VERSION, seq: 1, view }); // new host page
    g.hostEnd.send({ type: 'update', v: PROTOCOL_VERSION, seq: 2, view });
    await flush();
    expect(views).toHaveLength(3);
  });
});

describe('host reload', () => {
  it('saves after every change and continues from the saved game', async () => {
    const store = new MemoryStore();
    const peerId = newHostPeerId();
    let host = makeHost({
      onChange: (state) => saveHostGame(store, { peerId, players: PLAYERS, state }),
    });
    const a = connect(host, 'aaaaaaaa');
    await flush();
    a.guest.requestMove(mv('e2', 'e4'));
    await flush();
    host.move(mv('c7', 'c5'));
    await flush();

    // The host's tab reloads: the guest's connection drops, the game is restored.
    a.gt.close();
    const saved = loadHostGame(store)!;
    expect(saved.peerId).toBe(peerId);
    host = makeHost({ state: saved.state, players: saved.players });
    expect(host.hasStarted).toBe(true);
    const again = connect(host, 'aaaaaaaa');
    await flush();
    const v = again.guest.currentView!;
    expect(v.moveList.map((e) => e.text)).toEqual(['e4', 'c5']);
    expect(v.clocks.running).toBe('w');
    again.guest.requestMove(mv('g1', 'f3'));
    await flush();
    expect(host.gameState.moveList.at(-1)!.text).toBe('Nf3');
  });

  it('drops saves from another version or that do not parse', () => {
    const store = new MemoryStore();
    expect(loadHostGame(store)).toBeNull();
    store.setItem(HOST_SAVE_KEY, '{not json');
    expect(loadHostGame(store)).toBeNull();
    saveHostGame(store, { peerId: newHostPeerId(), players: PLAYERS, state: createInitialState() });
    expect(loadHostGame(store)).not.toBeNull();
    const old = JSON.parse(store.getItem(HOST_SAVE_KEY)!);
    store.setItem(HOST_SAVE_KEY, JSON.stringify({ ...old, v: PROTOCOL_VERSION + 1 }));
    expect(loadHostGame(store)).toBeNull();
    clearHostGame(store);
    expect(store.getItem(HOST_SAVE_KEY)).toBeNull();
  });
});

describe('ids', () => {
  it('makes host peer ids of the form properchess- plus 12 characters', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = newHostPeerId();
      expect(id).toMatch(/^properchess-[a-z0-9]{12}$/);
      expect(isHostPeerId(id)).toBe(true);
      ids.add(id);
    }
    expect(ids.size).toBe(200);
    expect(isHostPeerId('properchess-ABC')).toBe(false);
    expect(isHostPeerId('other-abcdefghijkl')).toBe(false);
  });

  it('uses every character of the alphabet', () => {
    const chars = new Set(randomToken(5000));
    expect(chars.size).toBe(36);
  });
});
