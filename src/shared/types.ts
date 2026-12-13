// Types shared by host and guest. Nothing here may depend on the rules engine.

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export type File = (typeof FILES)[number];
export type Rank = (typeof RANKS)[number];
export type Square = `${File}${Rank}`;

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionType = 'n' | 'b' | 'r' | 'q';

/** Opaque, stable identifier of one piece for the whole game. Carries no type or color. */
export type PieceId = string;

export type ResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'repetition'
  | 'fifty-move'
  | 'insufficient'
  | 'resignation'
  | 'urination';

export interface GameResult {
  /** null for a draw */
  winner: Color | null;
  reason: ResultReason;
}

/** One half-move slot in the move list: a normal move, or later an event. */
export interface MoveEntry {
  moveNumber: number;
  color: Color;
  text: string;
}

/** Display-only clocks. Nobody loses on time. */
export interface ClockState {
  remaining: Record<Color, number>;
  /** Side whose clock is running, or null when stopped. */
  running: Color | null;
  /** Host timestamp (ms) at which `remaining` was last brought up to date. */
  since: number;
}

export const ALL_SQUARES: readonly Square[] = RANKS.flatMap((r) =>
  FILES.map((f) => `${f}${r}` as Square),
);

export function otherColor(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

export function fileOf(sq: Square): File {
  return sq[0] as File;
}

export function rankOf(sq: Square): number {
  return Number(sq[1]);
}

export function isSquare(s: unknown): s is Square {
  return typeof s === 'string' && /^[a-h][1-8]$/.test(s);
}
