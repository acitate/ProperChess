import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { toFen } from '../../src/engine/fen';
import { applyMove, startGame } from '../../src/engine/game';
import { legalMoves } from '../../src/engine/rules';
import { createInitialState } from '../../src/engine/state';
import { rng } from '../helpers';

/**
 * Plays seeded random games with the engine and with a plain chess.js game in
 * parallel, and checks that they agree on every ply.
 */
describe('random games agree with chess.js', () => {
  const GAMES = 10;

  it(`plays ${GAMES} games`, () => {
    const endings: Record<string, number> = {};
    for (let seed = 1; seed <= GAMES; seed++) {
      const rand = rng(seed);
      let s = startGame(createInitialState(), 0);
      const chess = new Chess();

      while (!s.result) {
        const moves = legalMoves(s);
        const m = moves[Math.floor(rand() * moves.length)]!;
        const req = m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to };
        s = applyMove(s, req, 0)!.state;
        const played = chess.move({ from: m.from, to: m.to, promotion: m.promotion });

        // Ids stay unique and every piece is on its own square.
        const squares = Object.values(s.pieces).map((p) => p.square);
        expect(new Set(squares).size).toBe(squares.length);

        // Same position (the en passant field may be written differently).
        const [ours, theirs] = [toFen(s).split(' '), chess.fen().split(' ')];
        expect([ours[0], ours[1], ours[2], ours[4], ours[5]]).toEqual([
          theirs[0], theirs[1], theirs[2], theirs[4], theirs[5],
        ]);
        expect(s.moveList.at(-1)!.text).toBe(played.san);

        if (s.result) {
          const r = s.result.reason;
          endings[r] = (endings[r] ?? 0) + 1;
          if (r === 'checkmate') expect(chess.isCheckmate()).toBe(true);
          if (r === 'stalemate') expect(chess.isStalemate()).toBe(true);
          if (r === 'insufficient') expect(chess.isInsufficientMaterial()).toBe(true);
          if (r === 'repetition') expect(chess.isThreefoldRepetition()).toBe(true);
          if (r === 'fifty-move') expect(chess.isDrawByFiftyMoves()).toBe(true);
        } else {
          expect(chess.isGameOver()).toBe(false);
        }
      }
    }
    // Random play reaches several kinds of endings; make sure the test exercises them.
    expect(Object.keys(endings).length).toBeGreaterThanOrEqual(2);
  }, 120_000);
});
