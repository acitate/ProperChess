import { applyMove, startGame } from '../src/engine/game';
import { legalMoves } from '../src/engine/rules';
import { createInitialState } from '../src/engine/state';
import type { GameState } from '../src/engine/state';

/** Small deterministic PRNG (mulberry32), so random tests are reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Play SAN moves (with or without +/#) from `start`, failing loudly on an illegal one. */
export function playSan(sans: readonly string[], start: GameState = startGame(createInitialState(), 0)): GameState {
  let s = start;
  for (const san of sans) {
    const bare = san.replace(/[+#!?]+$/, '');
    const m = legalMoves(s).find((x) => x.san === bare);
    if (!m) throw new Error(`Illegal move ${san} in ${s.moveList.map((e) => e.text).join(' ')}`);
    const req = m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to };
    s = applyMove(s, req, 0)!.state;
  }
  return s;
}

/** The id of the piece standing on `sq`. */
export function idAt(s: GameState, sq: string): string | undefined {
  return Object.values(s.pieces).find((p) => p.square === sq)?.id;
}
