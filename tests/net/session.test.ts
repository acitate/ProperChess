import { describe, expect, it } from 'vitest';
import { projectView } from '../../src/engine/projection';
import { createInitialState, stateFromFen } from '../../src/engine/state';
import { GuestSession } from '../../src/net/guest';
import { HostSession } from '../../src/net/host';
import { createLoopbackPair } from '../../src/net/loopbackTransport';
import { PROTOCOL_VERSION } from '../../src/shared/protocol';
import type { HostMessage, RejectReason } from '../../src/shared/protocol';
import type { PlayerView } from '../../src/shared/view';
import { PLAYER_VIEW_KEYS, VIEW_PIECE_KEYS } from '../../src/shared/view';

/** Let every queued loopback message be delivered. */
const flush = () => new Promise((r) => setTimeout(r, 0));

const PLAYERS = { w: { label: 'White', rating: 1200 }, b: { label: 'Black', rating: 1300 } };

function setup(state = createInitialState()) {
  let now = 1000;
  const host = new HostSession({ state, now: () => now, players: PLAYERS });
  const [ht, gt] = createLoopbackPair();
  host.attachGuest(ht);
  const guest = new GuestSession(gt);
  const rejects: RejectReason[] = [];
  guest.onReject((r) => rejects.push(r));
  let hostView!: PlayerView;
  host.onView((v) => (hostView = v));
  return {
    host,
    guest,
    gt,
    rejects,
    hostView: () => hostView,
    advance: (ms: number) => (now += ms),
  };
}

const board = (v: PlayerView) =>
  v.pieces.map((p) => `${p.id}:${p.color}${p.type}@${p.square}`).sort();

describe('host and guest over loopback', () => {
  it('sends a snapshot after hello and starts White’s clock', async () => {
    const { guest, hostView } = setup();
    await flush();
    const v = guest.currentView!;
    expect(v.you).toBe('w');
    expect(v.legalMoves).toHaveLength(20);
    expect(v.clocks.running).toBe('w');
    expect(hostView().you).toBe('b');
    expect(hostView().legalMoves).toHaveLength(0);
  });

  it('plays a scripted game to mate with both sides agreeing', async () => {
    const { host, guest, hostView, advance } = setup();
    await flush();
    const script: [side: 'w' | 'b', from: string, to: string][] = [
      ['w', 'e2', 'e4'],
      ['b', 'e7', 'e5'],
      ['w', 'f1', 'c4'],
      ['b', 'b8', 'c6'],
      ['w', 'd1', 'h5'],
      ['b', 'g8', 'f6'],
      ['w', 'h5', 'f7'],
    ];
    for (const [side, from, to] of script) {
      advance(2000);
      if (side === 'w') guest.requestMove({ from: from as never, to: to as never });
      else expect(host.move({ from: from as never, to: to as never })).toBe(true);
      await flush();
      expect(board(guest.currentView!)).toEqual(board(hostView()));
    }
    const v = guest.currentView!;
    expect(v.result).toEqual({ winner: 'w', reason: 'checkmate' });
    expect(v.moveList.map((e) => e.text)).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
    expect(v.checks).toEqual(['e8']);
    expect(v.missing.b).toEqual(['p']);
    expect(hostView().result).toEqual(v.result);
    expect(v.clocks.running).toBeNull();
  });

  it('rejects illegal and out-of-turn guest moves without changing anything', async () => {
    const { host, guest, rejects } = setup();
    await flush();
    const before = host.gameState;
    guest.requestMove({ from: 'e2', to: 'e5' });
    await flush();
    expect(rejects).toEqual(['illegal']);
    expect(host.gameState).toBe(before);

    guest.requestMove({ from: 'e2', to: 'e4' });
    await flush();
    guest.requestMove({ from: 'd2', to: 'd4' });
    await flush();
    expect(rejects).toEqual(['illegal', 'not-your-turn']);
    expect(host.gameState.moveList).toHaveLength(1);
  });

  it('does not let the host move for White', async () => {
    const { host } = setup();
    await flush();
    expect(host.move({ from: 'e2', to: 'e4' })).toBe(false);
  });

  it('rejects malformed messages and other protocol versions', async () => {
    const { gt, rejects } = setup();
    await flush();
    gt.send({ type: 'move', v: PROTOCOL_VERSION, from: 'z9', to: 'e4' } as never);
    gt.send({ type: 'hello', v: PROTOCOL_VERSION, guest: 'NOT VALID' });
    await flush();
    expect(rejects).toEqual(['bad-message', 'bad-message']);
  });

  it('handles promotion requests', async () => {
    const { guest } = setup(stateFromFen('7k/P7/8/8/8/8/8/K7 w - - 0 1'));
    await flush();
    guest.requestMove({ from: 'a7', to: 'a8', promotion: 'n' });
    await flush();
    const v = guest.currentView!;
    expect(v.pieces.find((p) => p.square === 'a8')).toMatchObject({ type: 'n', color: 'w' });
    expect(v.moveList.at(-1)!.text).toBe('a8=N');
  });

  it('ends the game when the guest resigns', async () => {
    const { guest, hostView } = setup();
    await flush();
    guest.resign();
    await flush();
    expect(hostView().result).toEqual({ winner: 'b', reason: 'resignation' });
  });

  it('numbers host messages in increasing order', async () => {
    const state = createInitialState();
    const host = new HostSession({ state, players: PLAYERS });
    const [ht, gt] = createLoopbackPair();
    host.attachGuest(ht);
    const seqs: number[] = [];
    gt.onMessage((m) => seqs.push((m as HostMessage).seq));
    gt.send({ type: 'hello', v: PROTOCOL_VERSION, guest: 'guest0001' });
    await flush();
    gt.send({ type: 'move', v: PROTOCOL_VERSION, from: 'e2', to: 'e4' });
    gt.send({ type: 'move', v: PROTOCOL_VERSION, from: 'e2', to: 'e4' });
    await flush();
    expect(seqs).toEqual([1, 2, 3]);
  });
});

describe('projection', () => {
  it('carries exactly the fields of the view type', () => {
    const v = projectView(createInitialState(), 'w', 0, PLAYERS);
    expect(Object.keys(v).sort()).toEqual([...PLAYER_VIEW_KEYS].sort());
    for (const p of v.pieces) expect(Object.keys(p).sort()).toEqual([...VIEW_PIECE_KEYS].sort());
  });

  it('gives legal moves only to the side to move', () => {
    const s = createInitialState();
    expect(projectView(s, 'w', 0, PLAYERS).legalMoves).toHaveLength(20);
    expect(projectView(s, 'b', 0, PLAYERS).legalMoves).toHaveLength(0);
  });

  it('does not count promoted pawns as missing', () => {
    const s = stateFromFen('QQ5k/8/8/8/8/8/PPPPPP2/RNBQKBNR w - - 0 1');
    const v = projectView(s, 'w', 0, PLAYERS);
    expect(v.missing.w).toEqual([]);
    expect(v.missing.b).toEqual(['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p', 'n', 'n', 'b', 'b', 'r', 'r', 'q']);
  });
});
