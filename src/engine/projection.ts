import type { Color, PieceType, Square } from '../shared/types';
import { ALL_SQUARES, FILES, fileOf, rankOf } from '../shared/types';
import type { EffectKind, PlayerInfo, PlayerView, ViewMove, ViewPiece } from '../shared/view';
import { remainingAt } from './clocks';
import { hasModifier } from './modifiers';
import { chessFor, moveSet } from './rules';
import type { EngineMove } from './rules';
import { piecesOf } from './state';
import type { GameState } from './state';

const START_COUNT: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const ORDER: PieceType[] = ['p', 'n', 'b', 'r', 'q'];

/**
 * Build the view one player is allowed to see. Every field is copied
 * explicitly, so nothing from the full state reaches a player by accident.
 */
export function projectView(
  s: GameState,
  viewer: Color,
  now: number,
  players: Record<Color, PlayerInfo>,
): PlayerView {
  const chess = chessFor(s);
  const visible = viewer === 'w' && !s.result && hasModifier(s, 'outage') ? outageVisible(s) : null;
  const seen = (sq: Square) => visible === null || visible.includes(sq);
  const pieces: ViewPiece[] = Object.values(s.pieces).filter((p) => seen(p.square)).map((p) => ({
    id: p.id,
    type: p.type,
    color: p.color,
    square: p.square,
    inverted: s.inverted.includes(p.id),
  }));

  const toView = (m: EngineMove): ViewMove =>
    m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to };
  let legal: ViewMove[] = [];
  let refused: ViewMove[] = [];
  let reactions: Square[] = [];
  if (!s.result && s.turn === viewer) {
    const set = moveSet(s, chess);
    legal = set.legal.map(toView);
    refused = set.refused.map(toView);
    reactions = [...set.reactions];
  }
  const effects: EffectKind[] = s.modifiers
    .filter((m) => m.turnsLeft > 0 && (m.kind !== 'outage' || viewer === 'w'))
    .map((m) => m.kind);

  const king = piecesOf(s, s.turn, 'k')[0];
  const check = king && chess.inCheck() ? king.square : null;

  return {
    you: viewer,
    turn: s.turn,
    pieces,
    legalMoves: legal,
    refusedMoves: refused,
    reactions,
    effects,
    visible,
    // In the dark the victim does not see where Black's last action was.
    lastAction: visible ? [] : [...s.lastAction],
    check,
    moveList: s.moveList.map((e) => ({ moveNumber: e.moveNumber, color: e.color, text: e.text })),
    clocks: {
      remaining: { w: remainingAt(s.clocks, 'w', now), b: remainingAt(s.clocks, 'b', now) },
      running: s.clocks.running,
    },
    missing: { w: missingPieces(s, 'w'), b: missingPieces(s, 'b') },
    players: {
      w: { label: players.w.label, rating: players.w.rating },
      b: { label: players.b.label, rating: players.b.rating },
    },
    result: s.result ? { winner: s.result.winner, reason: s.result.reason } : null,
    craters: [...s.craters],
  };
}

/** Pieces of `color` no longer on the board, compared with a full starting set. */
export function missingPieces(s: GameState, color: Color): PieceType[] {
  const count: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const p of piecesOf(s, color)) count[p.type] += 1;
  // A promoted piece came from a pawn, so it doesn't make a pawn "missing".
  let promoted = 0;
  for (const t of ['n', 'b', 'r', 'q'] as const) promoted += Math.max(0, count[t] - START_COUNT[t]);
  const out: PieceType[] = [];
  for (const t of ORDER) {
    const gone = t === 'p' ? START_COUNT.p - count.p - promoted : START_COUNT[t] - count[t];
    for (let i = 0; i < gone; i++) out.push(t);
  }
  return out;
}

/** Lights Out: White's pieces, their squares and the 8 squares around each. */
export function outageVisible(s: GameState): Square[] {
  const lit = new Set<Square>();
  for (const p of piecesOf(s, 'w')) {
    const f = FILES.indexOf(fileOf(p.square));
    const r = rankOf(p.square);
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        const file = FILES[f + df];
        const rank = r + dr;
        if (file && rank >= 1 && rank <= 8) lit.add(`${file}${rank}` as Square);
      }
    }
  }
  return ALL_SQUARES.filter((sq) => lit.has(sq));
}
