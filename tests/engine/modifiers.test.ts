import { describe, expect, it } from 'vitest';
import { applyEvent, isEventAvailable } from '../../src/engine/events';
import { applyMove } from '../../src/engine/game';
import { projectView } from '../../src/engine/projection';
import { moveSet } from '../../src/engine/rules';
import { stateFromSetup } from '../../src/engine/setup';
import type { GameState } from '../../src/engine/state';
import type { EventId } from '../../src/shared/events';
import type { Square } from '../../src/shared/types';

const PLAYERS = { w: { label: 'White', rating: 1200 }, b: { label: 'Black', rating: 1300 } };

function event(s: GameState, id: EventId, input: Square[] = []) {
  const out = applyEvent(s, id, input, 0);
  if (!out) throw new Error(`${id} refused`);
  return out;
}

function move(s: GameState, from: string, to: string) {
  const out = applyMove(s, { from: from as Square, to: to as Square }, 0);
  if (!out) throw new Error(`${from}-${to} refused`);
  return out;
}

const can = (s: GameState, from: string, to: string) =>
  moveSet(s).legal.some((m) => m.from === from && m.to === to);

/** e4/e5 face each other; White's knight could take on e5. Black to move at move 8. */
const OPEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 8';

describe('modifier durations', () => {
  it('covers exactly the victim’s next N turns and then announces the end', () => {
    let s = event(stateFromSetup(OPEN), 'christmasTruce').state;
    expect(can(s, 'f3', 'e5')).toBe(false); // victim turn 1
    let out = move(s, 'b1', 'c3');
    expect(out.clips).toEqual([]);
    s = move(out.state, 'a7', 'a6').state;
    expect(can(s, 'f3', 'e5')).toBe(false); // victim turn 2
    out = move(s, 'a2', 'a3');
    expect(out.clips).toEqual(['truce_end']);
    s = move(out.state, 'a6', 'a5').state;
    expect(s.modifiers).toEqual([]);
    expect(can(s, 'f3', 'e5')).toBe(true); // over
  });

  it('Lights Out lasts one victim turn', () => {
    const s = event(stateFromSetup(OPEN), 'lightsOut').state;
    const out = move(s, 'b1', 'c3');
    expect(out.clips).toEqual(['lights_back']);
    expect(out.state.modifiers).toEqual([]);
  });

  it('overlapping modifiers each keep their own count', () => {
    let s = event(stateFromSetup(OPEN), 'christmasTruce').state;
    s = move(s, 'b1', 'c3').state;
    s = event(s, 'pawnStrike').state;
    expect(s.modifiers.map((m) => [m.kind, m.turnsLeft])).toEqual([
      ['truce', 1],
      ['strike', 2],
    ]);
    // No captures and no pawn moves now.
    expect(can(s, 'f3', 'e5')).toBe(false);
    expect(can(s, 'a2', 'a3')).toBe(false);
    const out = move(s, 'f3', 'g5');
    expect(out.clips).toEqual(['truce_end']);
    s = move(out.state, 'a7', 'a6').state;
    expect(can(s, 'g5', 'f7')).toBe(true);
    expect(can(s, 'a2', 'a3')).toBe(false);
    expect(move(s, 'c3', 'd5').clips).toEqual(['strike_end']);
  });

  it('lifts every modifier when the victim would have no move, and still counts the turn', () => {
    // White's only moves are pawn moves; the strike would leave nothing.
    // Black's knight covers b1, so White's king is stuck.
    let s = stateFromSetup('k7/8/8/8/8/8/PP1n4/K7 w - - 0 20');
    s.modifiers = [{ kind: 'strike', turnsLeft: 2 }];
    const set = moveSet(s);
    expect(set.legal.length).toBeGreaterThan(0);
    expect(set.reactions).toEqual([]);
    const out = move(s, 'b2', 'b3');
    expect(out.state.modifiers).toEqual([{ kind: 'strike', turnsLeft: 1 }]);
  });
});

describe('Christmas Truce', () => {
  it('needs move 8 and a head-to-head pawn pair', () => {
    expect(isEventAvailable(stateFromSetup(OPEN), 'christmasTruce')).toBe(true);
    expect(isEventAvailable(stateFromSetup(OPEN.replace(/8$/, '7')), 'christmasTruce')).toBe(false);
    expect(isEventAvailable(stateFromSetup('4k3/4p3/8/8/8/8/4P3/4K3 b - - 0 9'), 'christmasTruce')).toBe(false);
    expect(isEventAvailable(stateFromSetup('4k3/8/8/4p3/4P3/8/8/4K3 b - - 0 9'), 'christmasTruce')).toBe(true);
  });

  it('refuses the victim’s captures but lets them be tried, and lets Black capture', () => {
    const s = event(stateFromSetup(OPEN), 'christmasTruce').state;
    const set = moveSet(s);
    expect(set.refused.map((m) => `${m.from}${m.to}`)).toEqual(['f3e5']);
    expect(set.legal.some((m) => m.capturedId)).toBe(false);
    const view = projectView(s, 'w', 0, PLAYERS);
    expect(view.refusedMoves).toEqual([{ from: 'f3', to: 'e5' }]);
    expect(view.effects).toEqual(['truce']);
    expect(projectView(s, 'b', 0, PLAYERS).effects).toEqual(['truce']);
  });

  it('plays the betrayal line on Black’s first capture during the truce, once', () => {
    let s = event(stateFromSetup('r3k3/8/8/4p3/4P3/5N2/8/R3K2b b - - 0 8'), 'christmasTruce').state;
    s = move(s, 'a1', 'a2').state;
    const out = move(s, 'a8', 'a2');
    expect(out.clips).toEqual(['truce_betrayal']); // not "first blood"
    expect(out.state.playedClips.clips).toContain('truce_betrayal');
    expect(out.state.playedClips.clips).toContain('first_capture');
  });

  it('picks the pair nearest the centre for the cutscene', () => {
    const s = stateFromSetup('4k3/8/p6p/P2p3P/3P4/8/8/4K3 b - - 0 9');
    const out = event(s, 'christmasTruce');
    expect(out.cutscene('w').params).toMatchObject({ white: 'd4', black: 'd5' });
    expect(out.state.moveList.at(-1)!.text).toBe('Christmas Truce');
  });
});

describe('Pawn Strike', () => {
  it('needs 3 White pawns and a legal non-pawn move for White', () => {
    expect(isEventAvailable(stateFromSetup(OPEN), 'pawnStrike')).toBe(true);
    expect(isEventAvailable(stateFromSetup('4k3/8/8/8/8/8/PP6/4K3 b - - 0 9'), 'pawnStrike')).toBe(false);
    // The king can still step to b1 ...
    expect(isEventAvailable(stateFromSetup('4k3/8/8/8/8/8/PPP5/K7 b - - 0 9'), 'pawnStrike')).toBe(true);
    // ... but not with Black's knight covering it: only pawn moves are left.
    expect(isEventAvailable(stateFromSetup('4k3/8/8/8/8/8/PPPn4/K7 b - - 0 9'), 'pawnStrike')).toBe(false);
  });

  it('stops White’s pawns: they react instead of moving', () => {
    const s = event(stateFromSetup(OPEN), 'pawnStrike').state;
    const set = moveSet(s);
    expect(set.legal.some((m) => m.from[1] === '2' && m.from !== 'f2' && m.to[1] !== '1')).toBe(false);
    expect(set.reactions.sort()).toEqual(['a2', 'b2', 'c2', 'd2', 'e4', 'f2', 'g2', 'h2']);
    expect(projectView(s, 'w', 0, PLAYERS).reactions).toHaveLength(8);
    expect(projectView(s, 'b', 0, PLAYERS).reactions).toEqual([]);
  });

  it('gives the monarchy sign to the pawn nearest White’s king', () => {
    const out = event(stateFromSetup(OPEN), 'pawnStrike');
    expect(out.cutscene('w').params).toMatchObject({ monarchist: 'd2' });
  });
});

describe('Lights Out', () => {
  it('is offered from move 5', () => {
    expect(isEventAvailable(stateFromSetup(OPEN.replace(/8$/, '4')), 'lightsOut')).toBe(false);
    expect(isEventAvailable(stateFromSetup(OPEN.replace(/8$/, '5')), 'lightsOut')).toBe(true);
  });

  it('shows the victim only White’s pieces and the squares around them', () => {
    const s = event(stateFromSetup('r3k3/8/8/8/8/8/8/R3K3 b - - 0 9'), 'lightsOut').state;
    const v = projectView(s, 'w', 0, PLAYERS);
    expect(v.visible!.sort()).toEqual(['a1', 'a2', 'b1', 'b2', 'd1', 'd2', 'e1', 'e2', 'f1', 'f2'].sort());
    expect(v.pieces.map((p) => p.square).sort()).toEqual(['a1', 'e1']);
    for (const p of v.pieces) expect(v.visible).toContain(p.square);
    expect(v.lastAction).toEqual([]);
    expect(v.effects).toEqual(['outage']);
    // The troller's screen does not change.
    const host = projectView(s, 'b', 0, PLAYERS);
    expect(host.visible).toBeNull();
    expect(host.pieces).toHaveLength(4);
    expect(host.effects).toEqual([]);
    expect(event(stateFromSetup('r3k3/8/8/8/8/8/8/R3K3 b - - 0 9'), 'lightsOut').cutscene('b').params).toEqual({
      dark: false,
    });
  });

  it('the lights-back line wins over the move’s own lines', () => {
    const s = event(stateFromSetup('r3k3/8/8/8/8/8/8/R3K3 b - - 0 9'), 'lightsOut').state;
    const out = move(s, 'a1', 'a8');
    expect(out.clips).toEqual(['lights_back']);
    expect(projectView(out.state, 'w', 0, PLAYERS).visible).toBeNull();
  });
});
