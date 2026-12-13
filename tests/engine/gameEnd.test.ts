import { describe, expect, it } from 'vitest';
import { applyMove, resign, startGame } from '../../src/engine/game';
import { stateFromFen } from '../../src/engine/state';
import { playSan } from '../helpers';

describe('game end', () => {
  it('detects checkmate (fool’s mate) and writes #', () => {
    const s = playSan(['f3', 'e5', 'g4', 'Qh4']);
    expect(s.result).toEqual({ winner: 'b', reason: 'checkmate' });
    expect(s.moveList.at(-1)!.text).toBe('Qh4#');
    expect(s.clocks.running).toBeNull();
  });

  it('accepts no moves once the game is over', () => {
    const s = playSan(['f3', 'e5', 'g4', 'Qh4']);
    expect(applyMove(s, { from: 'a2', to: 'a3' }, 0)).toBeNull();
    expect(resign(s, 'w', 0)).toBeNull();
  });

  it('detects stalemate', () => {
    const s = stateFromFen('7k/8/6Q1/8/8/8/8/K7 w - - 0 1');
    const out = applyMove(s, { from: 'g6', to: 'f7' }, 0)!;
    expect(out.state.result).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('detects threefold repetition', () => {
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
    const s = playSan([...shuffle, ...shuffle]);
    expect(s.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('does not call two repetitions a draw', () => {
    const s = playSan(['Nf3', 'Nf6', 'Ng1', 'Ng8']);
    expect(s.result).toBeNull();
  });

  it('applies the 50-move rule', () => {
    const s = startGame(stateFromFen('4k3/8/8/8/8/8/8/R3K3 w - - 99 80'), 0);
    const out = applyMove(s, { from: 'a1', to: 'a2' }, 0)!;
    expect(out.state.result).toEqual({ winner: null, reason: 'fifty-move' });
  });

  it('prefers checkmate over the 50-move rule', () => {
    const s = startGame(stateFromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 99 80'), 0);
    const out = applyMove(s, { from: 'a1', to: 'a8' }, 0)!;
    expect(out.state.result?.reason).toBe('checkmate');
  });

  it('detects insufficient material after the last capture', () => {
    const s = startGame(stateFromFen('4k3/8/8/8/8/8/3p4/4K3 w - - 0 1'), 0);
    const out = applyMove(s, { from: 'e1', to: 'd2' }, 0)!;
    expect(out.state.result).toEqual({ winner: null, reason: 'insufficient' });
  });

  it('ends the game by resignation', () => {
    const s = resign(playSan(['e4']), 'b', 0)!;
    expect(s.result).toEqual({ winner: 'w', reason: 'resignation' });
  });
});
