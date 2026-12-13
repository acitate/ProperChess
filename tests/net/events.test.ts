import { describe, expect, it } from 'vitest';
import { stateFromSetup } from '../../src/engine/setup';
import type { SetupFlags } from '../../src/engine/setup';
import { GuestSession } from '../../src/net/guest';
import type { GuestUpdate } from '../../src/net/guest';
import { HostSession } from '../../src/net/host';
import { createLoopbackPair } from '../../src/net/loopbackTransport';
import type { ViewUpdate } from '../../src/shared/events';
import type { RejectReason } from '../../src/shared/protocol';

const flush = () => new Promise((r) => setTimeout(r, 0));
const PLAYERS = { w: { label: 'White', rating: 1200 }, b: { label: 'Black', rating: 1300 } };
const MID = 'r3k2r/ppp2ppp/2nqbn2/3pp3/3PP3/2NQBN2/PPP2PPP/R3K2R b KQkq - 4 10';

function setup(fen = MID, flags: SetupFlags = {}) {
  let now = 1000;
  const host = new HostSession({ state: stateFromSetup(fen, flags), now: () => now, players: PLAYERS });
  const [ht, gt] = createLoopbackPair();
  host.attachGuest(ht);
  const guest = new GuestSession(gt, 'guest0001');
  const hostUpdates: ViewUpdate[] = [];
  const guestUpdates: GuestUpdate[] = [];
  const rejects: RejectReason[] = [];
  host.onUpdate((u) => hostUpdates.push(u));
  guest.onUpdate((u) => guestUpdates.push(u));
  guest.onReject((r) => rejects.push(r));
  return { host, guest, hostUpdates, guestUpdates, rejects, advance: (ms: number) => (now += ms) };
}

describe('events over the connection', () => {
  it('sends both players the new view with the cutscene', async () => {
    const { host, hostUpdates, guestUpdates } = setup();
    await flush();
    expect(host.availableEvents()).toEqual([
      'rookInversion',
      'spySoldier',
      'christmasTruce',
      'megachessatron',
      'cardboardKing',
      'horseRunsAway',
      'pawnStrike',
      'lightsOut',
      'airStrike',
    ]);
    expect(host.eventTargets('airStrike', [])).toContain('d3');
    expect(host.useEvent('airStrike', ['d3'])).toBe(true);
    await flush();
    const h = hostUpdates.at(-1)!;
    const g = guestUpdates.at(-1)!;
    for (const u of [h, g]) {
      expect(u.cutscene).toEqual({
        eventId: 'airStrike',
        params: { square: 'd3', pieceId: expect.any(String) },
        clips: ['air_1', 'air_2', 'air_3'],
      });
      expect(u.view.craters).toEqual(['d3']);
      expect(u.view.moveList.at(-1)!.text).toBe('Air Strike (d3)');
      expect(u.clips).toBeUndefined();
    }
    expect(host.eventsUsed).toBe(1);
  });

  it('refuses events on White’s turn and unknown inputs', async () => {
    const { host } = setup(MID.replace(' b ', ' w '));
    await flush();
    expect(host.availableEvents()).toEqual([]);
    expect(host.useEvent('airStrike', ['d3'])).toBe(false);
    const b = setup();
    await flush();
    expect(b.host.useEvent('airStrike', ['e1'])).toBe(false);
    expect(b.host.useEvent('airStrike', ['e5'])).toBe(false);
  });

  it('holds the guest’s moves until its cutscene is over', async () => {
    const { host, guest, guestUpdates, rejects } = setup();
    await flush();
    host.useEvent('rookInversion', ['a8']);
    await flush();
    guest.requestMove({ from: 'a2', to: 'a3' });
    await flush();
    expect(rejects).toEqual(['busy']);
    guest.cutsceneDone(guestUpdates.at(-1)!.seq);
    guest.requestMove({ from: 'a2', to: 'a3' });
    await flush();
    expect(host.gameState.moveList.at(-1)!.text).toBe('a3');
  });

  it('stops waiting for a guest that never reports the cutscene', async () => {
    const { host, guest, rejects, advance } = setup();
    await flush();
    host.useEvent('rookInversion', ['a8']);
    await flush();
    advance(60_000);
    guest.requestMove({ from: 'a2', to: 'a3' });
    await flush();
    expect(rejects).toEqual([]);
    expect(host.gameState.turn).toBe('b');
  });

  it('sends move narration to both players', async () => {
    const { host, guest, hostUpdates, guestUpdates } = setup(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    );
    await flush();
    guest.requestMove({ from: 'e2', to: 'e4' });
    await flush();
    expect(guestUpdates.at(-1)!.clips).toEqual(['start']);
    expect(hostUpdates.at(-1)!.clips).toEqual(['start']);
    host.move({ from: 'e7', to: 'e5' });
    await flush();
    expect(guestUpdates.at(-1)!.clips).toBeUndefined();
  });

  it('refuses a capture during the truce with a line both players hear, once per turn', async () => {
    const { host, guest, guestUpdates } = setup('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 8');
    const rejects: [RejectReason, string | undefined][] = [];
    guest.onReject((r, clip) => rejects.push([r, clip]));
    const hostHeard: string[][] = [];
    host.onNarrate((c) => hostHeard.push(c));
    await flush();
    host.useEvent('christmasTruce', []);
    await flush();
    guest.cutsceneDone(guestUpdates.at(-1)!.seq);
    expect(guestUpdates.at(-1)!.view.refusedMoves).toEqual([{ from: 'f3', to: 'e5' }]);
    guest.requestMove({ from: 'f3', to: 'e5' });
    guest.requestMove({ from: 'f3', to: 'e5' });
    await flush();
    expect(rejects).toEqual([
      ['illegal', 'truce_blocked'],
      ['illegal', undefined],
    ]);
    expect(hostHeard).toEqual([['truce_blocked']]);
    expect(host.gameState.turn).toBe('w');
  });

  it('answers a poke on a striking pawn with a line, once per turn', async () => {
    const { host, guest, guestUpdates } = setup();
    const guestHeard: string[][] = [];
    const hostHeard: string[][] = [];
    guest.onNarrate((c) => guestHeard.push(c));
    host.onNarrate((c) => hostHeard.push(c));
    await flush();
    host.useEvent('pawnStrike', []);
    await flush();
    guest.cutsceneDone(guestUpdates.at(-1)!.seq);
    guest.poke('d3'); // not a pawn: ignored
    guest.poke('a2');
    guest.poke('b2');
    await flush();
    expect(guestHeard).toEqual([['strike_click']]);
    expect(hostHeard).toEqual([['strike_click']]);
  });

  it('plays the Golf Swing the guest asks for, and refuses it when unavailable', async () => {
    const { host, guest, guestUpdates, rejects } = setup('4k3/8/8/8/8/Q7/6PP/4q2K w - - 0 20', { mech: 'e1' });
    await flush();
    expect(guestUpdates.at(-1)!.view.golf).toEqual({ mech: 'e1', queens: ['a3'] });
    guest.golfSwing();
    await flush();
    const u = guestUpdates.at(-1)!;
    expect(u.cutscene).toMatchObject({ eventId: 'golfSwing', clips: ['golf_1', 'golf_2'] });
    expect(u.view.moveList.at(-1)!.text).toBe('Golf Swing (e1)');
    expect(host.gameState.mech).toBeNull();
    guest.cutsceneDone(u.seq);
    host.move({ from: 'e8', to: 'd8' });
    await flush();
    guest.golfSwing();
    await flush();
    expect(rejects).toEqual(['illegal']);
  });

  it('offers the finale at the threshold and ends the game with it', async () => {
    const { host, guestUpdates } = setup(MID, { finaleThreshold: 1 });
    await flush();
    expect(host.finaleAvailable()).toBe(false);
    host.useEvent('airStrike', ['d3']);
    await flush();
    expect(host.finaleAvailable()).toBe(false); // White to move
    const s = host.gameState;
    host.loadState({ ...s, turn: 'b' });
    expect(host.finaleAvailable()).toBe(true);
    expect(host.useFinale()).toBe(true);
    await flush();
    const u = guestUpdates.at(-1)!;
    expect(u.view.result).toEqual({ winner: 'b', reason: 'urination' });
    expect(u.cutscene).toMatchObject({ eventId: 'finale', clips: ['finale_1', 'finale_2', 'finale_3', 'finale_4'] });
  });
});
