import { describe, expect, it } from 'vitest';
import { applyMove, startGame } from '../../src/engine/game';
import { legalMoves } from '../../src/engine/rules';
import { createInitialState, stateFromFen } from '../../src/engine/state';
import type { GameState } from '../../src/engine/state';
import type { ClipId } from '../../src/shared/clips';

/** Play SAN moves and collect the clips each one triggers. */
function narrate(sans: string[], start: GameState = startGame(createInitialState(), 0)): ClipId[][] {
  let s = start;
  const out: ClipId[][] = [];
  for (const san of sans) {
    const m = legalMoves(s).find((x) => x.san === san.replace(/[+#]$/, ''));
    if (!m) throw new Error(`Illegal ${san}`);
    const res = applyMove(s, m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : m, 0)!;
    out.push(res.clips);
    s = res.state;
  }
  return out;
}

describe('normal-move narration', () => {
  it('comments on White’s first move: e4 or anything else', () => {
    expect(narrate(['e4', 'e5', 'Nf3'])).toEqual([['start'], [], []]);
    expect(narrate(['d4', 'd5'])).toEqual([['start_alt'], []]);
  });

  it('marks the first capture and the first check once', () => {
    const clips = narrate(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+', 'Qe2', 'Qxe2+', 'Bxe2']);
    expect(clips).toEqual([
      ['start'],
      [],
      ['first_capture'],
      [], // second capture: silent
      [],
      ['first_check'],
      [],
      ['queen_lost'], // a check again, but only the first one is narrated
      ['queen_lost'],
    ]);
  });

  it('comments once per side on castling', () => {
    const clips = narrate(['e4', 'e5', 'Nf3', 'Nf6', 'Bc4', 'Bc5', 'O-O', 'O-O']);
    expect(clips[6]).toEqual(['castle']);
    expect(clips[7]).toEqual(['castle']);
  });

  it('mourns every captured queen, but not one taken by the mech', () => {
    const fen = '4k3/8/8/3q4/8/8/3Q4/4K3 w - - 0 1';
    expect(narrate(['Qxd5'], stateFromFen(fen))).toEqual([['start_alt', 'first_capture', 'queen_lost']]);
    const s = stateFromFen('4k3/8/8/3q4/3Q4/8/8/4K3 b - - 0 1');
    s.mech = Object.values(s.pieces).find((p) => p.type === 'q' && p.color === 'b')!.id;
    expect(narrate(['Qxd4'], s)).toEqual([['first_capture']]);
  });

  it('says who mated: White or Black', () => {
    expect(narrate(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']).at(-1)).toEqual([
      'first_capture',
      'mate_victim',
    ]);
    expect(narrate(['f3', 'e5', 'g4', 'Qh4#'])).toEqual([['start_alt'], [], [], ['mate_troller']]);
  });

  it('remembers once-per-game clips in the state', () => {
    let s = startGame(createInitialState(), 0);
    for (const [from, to] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5']] as const) {
      s = applyMove(s, { from, to }, 0)!.state;
    }
    expect(s.playedClips.clips).toEqual(['first_capture']);
  });
});
