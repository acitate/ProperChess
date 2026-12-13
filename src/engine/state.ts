import type {
  ClockState,
  Color,
  GameResult,
  MoveEntry,
  PieceId,
  PieceType,
  Square,
} from '../shared/types';
import { FILES } from '../shared/types';
import { createClocks } from './clocks';

export interface Piece {
  id: PieceId;
  type: PieceType;
  color: Color;
  square: Square;
}

export type DisguiseKind = 'spy' | 'cardboard';
export type ModifierKind = 'truce' | 'strike' | 'outage';

export interface Modifier {
  kind: ModifierKind;
  /** Victim turns still covered, including the current one if it is the victim's turn. */
  turnsLeft: number;
}

export interface CastlingRights {
  w: { k: boolean; q: boolean };
  b: { k: boolean; q: boolean };
}

export interface GameSettings {
  finaleThreshold: number;
}

/**
 * The host's full, authoritative game state. Plain JSON so it can be cloned,
 * saved to sessionStorage and compared in tests. Pieces are keyed by stable id;
 * the FEN is derived from this (see fen.ts), never stored.
 */
export interface GameState {
  pieces: Record<PieceId, Piece>;
  nextPieceId: number;
  turn: Color;
  castling: CastlingRights;
  epSquare: Square | null;
  halfmoveClock: number;
  fullmoveNumber: number;
  /** Position keys since the last event, for threefold repetition. */
  repetition: string[];

  disguises: Record<PieceId, DisguiseKind>;
  inverted: PieceId[];
  /** Pawns drawn with a sword (former knights, Horse Runs Away). Decoration only. */
  swords: PieceId[];
  mech: PieceId | null;
  originalQueen: PieceId | null;
  /** Black's starting queen was captured (Queen Insurance needs this, not just its absence). */
  originalQueenCaptured: boolean;
  sect: 'light' | 'dark' | null;
  craters: Square[];
  modifiers: Modifier[];
  usedEvents: Record<string, number>;
  playedClips: { clips: string[]; castled: Color[] };
  lastAction: Square[];
  moveList: MoveEntry[];
  clocks: ClockState;
  result: GameResult | null;
  settings: GameSettings;
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface StateOptions {
  settings?: Partial<GameSettings>;
  clockMs?: number;
}

/** Build a state from any FEN. Piece ids are assigned a1..h1, a2..h8 in board order. */
export function stateFromFen(fen: string, opts: StateOptions = {}): GameState {
  const [placement, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  if (!placement || !turn) throw new Error(`Bad FEN: ${fen}`);
  const rows = placement.split('/');
  if (rows.length !== 8) throw new Error(`Bad FEN placement: ${fen}`);

  const found: { type: PieceType; color: Color; square: Square }[] = [];
  rows.forEach((row, i) => {
    const rank = 8 - i;
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        file += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        if (!'pnbrqk'.includes(lower) || file > 7) throw new Error(`Bad FEN piece: ${fen}`);
        found.push({
          type: lower as PieceType,
          color: ch === lower ? 'b' : 'w',
          square: `${FILES[file]}${rank}` as Square,
        });
        file += 1;
      }
    }
    if (file !== 8) throw new Error(`Bad FEN row: ${fen}`);
  });

  found.sort((a, b) => sqIndex(a.square) - sqIndex(b.square));
  const pieces: Record<PieceId, Piece> = {};
  let n = 1;
  for (const p of found) {
    const id = `p${n++}`;
    pieces[id] = { id, ...p };
  }

  const blackQueens = found.filter((p) => p.type === 'q' && p.color === 'b');
  const origQueen =
    blackQueens.length === 1
      ? Object.values(pieces).find((p) => p.type === 'q' && p.color === 'b')!.id
      : null;

  const c = castling ?? '-';
  return {
    pieces,
    nextPieceId: n,
    turn: turn === 'b' ? 'b' : 'w',
    castling: {
      w: { k: c.includes('K'), q: c.includes('Q') },
      b: { k: c.includes('k'), q: c.includes('q') },
    },
    epSquare: ep && ep !== '-' ? (ep as Square) : null,
    halfmoveClock: Number(half ?? 0),
    fullmoveNumber: Number(full ?? 1),
    repetition: [],
    disguises: {},
    inverted: [],
    swords: [],
    mech: null,
    originalQueen: origQueen,
    originalQueenCaptured: false,
    sect: null,
    craters: [],
    modifiers: [],
    usedEvents: {},
    playedClips: { clips: [], castled: [] },
    lastAction: [],
    moveList: [],
    clocks: createClocks(opts.clockMs),
    result: null,
    settings: { finaleThreshold: 3, ...opts.settings },
  };
}

export function createInitialState(opts: StateOptions = {}): GameState {
  return stateFromFen(START_FEN, opts);
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

export function serializeState(s: GameState): string {
  return JSON.stringify(s);
}

export function deserializeState(json: string): GameState {
  return JSON.parse(json) as GameState;
}

export function sqIndex(sq: Square): number {
  return (Number(sq[1]) - 1) * 8 + (sq.charCodeAt(0) - 97);
}

export function pieceAt(s: GameState, sq: Square): Piece | undefined {
  for (const id in s.pieces) {
    const p = s.pieces[id]!;
    if (p.square === sq) return p;
  }
  return undefined;
}

export function piecesOf(s: GameState, color: Color, type?: PieceType): Piece[] {
  return Object.values(s.pieces).filter(
    (p) => p.color === color && (type === undefined || p.type === type),
  );
}

/** Remove a piece and every flag that refers to it. */
export function removePiece(s: GameState, id: PieceId): void {
  delete s.pieces[id];
  delete s.disguises[id];
  s.inverted = s.inverted.filter((x) => x !== id);
  s.swords = s.swords.filter((x) => x !== id);
  if (s.mech === id) s.mech = null;
  if (s.originalQueen === id) {
    s.originalQueen = null;
    s.originalQueenCaptured = true;
  }
}

export function addPiece(s: GameState, type: PieceType, color: Color, square: Square): Piece {
  const id = `p${s.nextPieceId++}`;
  const p: Piece = { id, type, color, square };
  s.pieces[id] = p;
  return p;
}
