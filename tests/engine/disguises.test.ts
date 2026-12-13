import { describe, expect, it } from 'vitest';
import { applyEvent, isEventAvailable, nextTargets } from '../../src/engine/events';
import type { EventOutcome } from '../../src/engine/events';
import { applyMove } from '../../src/engine/game';
import { projectView } from '../../src/engine/projection';
import { legalMoves } from '../../src/engine/rules';
import { stateFromSetup } from '../../src/engine/setup';
import { pieceAt } from '../../src/engine/state';
import type { GameState } from '../../src/engine/state';
import type { EventId } from '../../src/shared/events';
import type { PromotionType, Square } from '../../src/shared/types';
import type { PlayerView } from '../../src/shared/view';

const PLAYERS = { w: { label: 'White', rating: 1200 }, b: { label: 'Black', rating: 1300 } };
const view = (s: GameState, c: 'w' | 'b') => projectView(s, c, 0, PLAYERS);
const pieceIn = (v: PlayerView, id: string) => v.pieces.find((p) => p.id === id)!;

function event(s: GameState, id: EventId, input: string[]): EventOutcome {
  const out = applyEvent(s, id, input as Square[], 0);
  if (!out) throw new Error(`${id} ${input.join(' ')} refused`);
  return out;
}
function move(s: GameState, from: string, to: string, promotion?: PromotionType) {
  const req = { from: from as Square, to: to as Square, ...(promotion ? { promotion } : {}) };
  const out = applyMove(s, req, 0);
  if (!out) throw new Error(`${from}-${to} refused`);
  return out;
}

/** The victim's view must not reveal a disguised piece's real type or colour anywhere. */
function expectNoLeak(s: GameState, id: string, shownAs: { type: string; color: string }) {
  const v = view(s, 'w');
  const p = pieceIn(v, id);
  expect(p).toMatchObject(shownAs);
  for (const piece of v.pieces) expect(piece.badge).toBeNull();
  const json = JSON.stringify(v);
  expect(json).not.toContain('cardboard');
  expect(json).not.toContain('disguise');
}

const QUIET = 'r3k3/pppp4/8/8/8/8/5PPP/4K2R b - - 0 6';

describe('Spy Soldier', () => {
  it('never places the spy where it would give check', () => {
    const s = stateFromSetup(QUIET);
    const targets = nextTargets(s, 'spySoldier', ['a7']);
    // A Black pawn on d2 or f2 would attack e1.
    expect(targets).not.toContain('d2');
    expect(targets).not.toContain('f2');
    expect(targets).toContain('e3');
    expect(targets).toContain('a2');
    for (const t of targets) expect(Number(t[1])).toBeGreaterThanOrEqual(2);
  });

  it('looks like a White pawn to the victim and like itself, with a badge, to the troller', () => {
    const out = event(stateFromSetup(QUIET), 'spySoldier', ['a7', 'c3']);
    const id = pieceAt(out.state, 'c3')!.id;
    expectNoLeak(out.state, id, { type: 'p', color: 'w' });
    expect(pieceIn(view(out.state, 'w'), id).look).toBe('spy');
    expect(pieceIn(view(out.state, 'b'), id)).toMatchObject({ type: 'p', color: 'b', badge: 'spy', look: null });
    // The victim cannot move it: it is not among their legal moves.
    expect(view(out.state, 'w').legalMoves.some((m) => m.from === 'c3')).toBe(false);
    expect(out.state.moveList.at(-1)!.text).toBe('Spy Soldier (c3)');
    expect(JSON.stringify(out.cutscene('w'))).not.toMatch(/"(type|color|badge)"/);
  });

  it('unmasks the first time the troller moves it', () => {
    let s = event(stateFromSetup(QUIET), 'spySoldier', ['a7', 'c3']).state;
    s = move(s, 'h2', 'h3').state;
    const out = move(s, 'c3', 'c2');
    const id = pieceAt(out.state, 'c2')!.id;
    expect(out.state.disguises[id]).toBeUndefined();
    expect(out.clips).toEqual(['spy_reveal']);
    expect(out.cutscene!('w')).toEqual({
      eventId: 'spyReveal',
      params: { square: 'c3', pieceId: id },
      clips: ['spy_reveal'],
    });
    expect(pieceIn(view(out.state, 'w'), id)).toMatchObject({ type: 'p', color: 'b', look: null });
  });

  it('counts as a White pawn in the victim’s captured pieces', () => {
    const s = event(stateFromSetup('r3k3/pppp4/8/8/8/8/5PPP/4K2R b - - 0 6'), 'spySoldier', ['a7', 'c3']).state;
    // Black has 3 pawns left on the board as far as the victim can tell: 5 are missing.
    expect(view(s, 'w').missing.b.filter((t) => t === 'p')).toHaveLength(5);
    expect(view(s, 'b').missing.b.filter((t) => t === 'p')).toHaveLength(4);
  });

  it('can be captured by the victim, which ends the disguise', () => {
    let s = event(stateFromSetup('r3k3/pppp4/8/8/8/8/5PPP/4K2R b - - 0 6'), 'spySoldier', ['a7', 'g3']).state;
    const id = pieceAt(s, 'g3')!.id;
    expect(legalMoves(s).some((m) => m.from === 'h2' && m.to === 'g3')).toBe(true);
    s = move(s, 'h2', 'g3').state;
    expect(s.pieces[id]).toBeUndefined();
    expect(s.disguises[id]).toBeUndefined();
  });

  it('can promote on rank 1', () => {
    let s = event(stateFromSetup('r3k3/pppp4/8/8/8/8/5PPP/4K2R b - - 0 6'), 'spySoldier', ['a7', 'b2']).state;
    s = move(s, 'h2', 'h3').state;
    const out = move(s, 'b2', 'b1', 'q');
    expect(pieceAt(out.state, 'b1')).toMatchObject({ type: 'q', color: 'b' });
    expect(Object.keys(out.state.disguises)).toEqual([]);
  });

  it('stays lit during Lights Out, since the victim thinks it is theirs', () => {
    let s = event(stateFromSetup('r3k3/pppp4/8/8/8/8/5PPP/4K2R b - - 0 6'), 'spySoldier', ['a7', 'a3']).state;
    s = move(s, 'h2', 'h3').state;
    s = event(s, 'lightsOut', []).state;
    const v = view(s, 'w');
    expect(v.visible).toContain('a3');
    expect(v.pieces.some((p) => p.square === 'a3')).toBe(true);
  });
});

describe('Cardboard King', () => {
  const POS = 'r3k3/pppp4/8/8/8/8/5PPP/R3K3 b - - 0 6';

  it('looks like a Black king to the victim, glowing red when White attacks it', () => {
    const out = event(stateFromSetup(POS), 'cardboardKing', ['a7']);
    const id = pieceAt(out.state, 'a7')!.id;
    expectNoLeak(out.state, id, { type: 'k', color: 'b' });
    const v = view(out.state, 'w');
    expect(v.checks).toEqual(['a7']); // White's a1 rook attacks it up the open a-file
    expect(view(out.state, 'b').checks).toEqual([]);
    expect(pieceIn(view(out.state, 'b'), id)).toMatchObject({ type: 'p', color: 'b', badge: 'cardboard' });
  });

  it('falls flat when White captures it', () => {
    let s = event(stateFromSetup(POS), 'cardboardKing', ['a7']).state;
    const id = pieceAt(s, 'a7')!.id;
    const out = move(s, 'a1', 'a7');
    expect(out.clips).toEqual(['cardboard_hit']);
    expect(out.cutscene!('w')).toMatchObject({ eventId: 'cardboardHit', params: { square: 'a7', pieceId: id } });
    s = out.state;
    expect(s.disguises[id]).toBeUndefined();
  });

  it('ends when the pawn promotes', () => {
    let s = event(stateFromSetup('4k3/8/8/8/8/8/p6P/4K3 b - - 0 6'), 'cardboardKing', ['a2']).state;
    s = move(s, 'h2', 'h3').state;
    s = move(s, 'a2', 'a1', 'q').state;
    expect(Object.keys(s.disguises)).toEqual([]);
    expect(pieceIn(view(s, 'w'), pieceAt(s, 'a1')!.id)).toMatchObject({ type: 'q', color: 'b' });
  });
});

describe('Wololo', () => {
  it('needs a clear diagonal from a Black bishop to a White pawn', () => {
    expect(isEventAvailable(stateFromSetup('4k3/8/2b5/8/4P3/8/8/4K3 b - - 0 6'), 'wololo')).toBe(true);
    // A piece on d5 blocks the diagonal.
    expect(isEventAvailable(stateFromSetup('4k3/8/2b5/3n4/4P3/8/8/4K3 b - - 0 6'), 'wololo')).toBe(false);
    expect(nextTargets(stateFromSetup('4k3/8/2b5/8/4P3/8/8/4K3 b - - 0 6'), 'wololo', ['c6'])).toEqual(['e4']);
  });

  it('converts the pawn, which then moves toward rank 1', () => {
    const s0 = stateFromSetup('4k3/8/2b5/8/4P3/8/7P/4K3 b - - 0 6');
    const id = pieceAt(s0, 'e4')!.id;
    let s = event(s0, 'wololo', ['c6', 'e4']).state;
    expect(s.pieces[id]).toMatchObject({ color: 'b', type: 'p', square: 'e4' });
    expect(s.moveList.at(-1)!.text).toBe('Wololo (e4)');
    s = move(s, 'h2', 'h3').state;
    expect(legalMoves(s).some((m) => m.from === 'e4' && m.to === 'e3')).toBe(true);
  });
});

describe('Horse Runs Away', () => {
  it('only takes a knight on ranks 2 to 7', () => {
    const start = stateFromSetup('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1');
    expect(nextTargets(start, 'horseRunsAway', [])).toEqual(['f3']);
    expect(isEventAvailable(stateFromSetup('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1'), 'horseRunsAway')).toBe(false);
  });

  it('leaves the rider: a White pawn with a sword', () => {
    const s0 = stateFromSetup('4k3/8/8/8/8/5N2/7P/4K3 b - - 0 6');
    const id = pieceAt(s0, 'f3')!.id;
    const s = event(s0, 'horseRunsAway', ['f3']).state;
    expect(s.pieces[id]).toMatchObject({ type: 'p', color: 'w' });
    expect(pieceIn(view(s, 'w'), id).look).toBe('sword');
    expect(pieceIn(view(s, 'b'), id).look).toBe('sword');
  });
});

describe('Bishop Schism', () => {
  it('needs Black bishops on both square colours', () => {
    expect(isEventAvailable(stateFromSetup('2b1kb2/8/8/8/8/8/7P/4K3 b - - 0 6'), 'bishopSchism')).toBe(true);
    // c8 and e6 are both light squares.
    expect(isEventAvailable(stateFromSetup('2b1k3/8/4b3/8/8/8/7P/4K3 b - - 0 6'), 'bishopSchism')).toBe(false);
  });

  it('sends the chosen bishop to the Sect area', () => {
    const out = event(stateFromSetup('2b1kb2/8/8/8/8/8/7P/4K3 b - - 0 6'), 'bishopSchism', ['f8']);
    expect(pieceAt(out.state, 'f8')).toBeUndefined();
    expect(out.state.sect).toBe('dark');
    expect(view(out.state, 'w').sect).toBe('dark');
    expect(out.cutscene('w').params).toMatchObject({ leaving: 'f8', staying: 'c8' });
  });
});
