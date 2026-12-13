import type {
  Color,
  GameResult,
  MoveEntry,
  PieceId,
  PieceType,
  PromotionType,
  Square,
} from './types';

/** A piece as one player is allowed to see it. */
export interface ViewPiece {
  id: PieceId;
  type: PieceType;
  color: Color;
  square: Square;
  /** Drawn upside down (Rook Inversion). */
  inverted: boolean;
}

export interface ViewMove {
  from: Square;
  to: Square;
  promotion?: PromotionType;
}

export interface PlayerInfo {
  label: string;
  rating: number;
}

export interface ViewClocks {
  remaining: Record<Color, number>;
  running: Color | null;
}

/**
 * Everything one player's screen needs. The host builds one per player from
 * the full game state; the guest only ever receives its own.
 */
export interface PlayerView {
  you: Color;
  turn: Color;
  pieces: ViewPiece[];
  /** Moves the viewer may make right now; empty when it is not their turn. */
  legalMoves: ViewMove[];
  lastAction: Square[];
  /** Square of the king in check, if any. */
  check: Square | null;
  moveList: MoveEntry[];
  /** Clock values at the moment the view was built. */
  clocks: ViewClocks;
  /** Pieces of each color that are no longer on the board. */
  missing: Record<Color, PieceType[]>;
  players: Record<Color, PlayerInfo>;
  result: GameResult | null;
  /** Decorative crater marks (Air Strike). */
  craters: Square[];
}

/** Keys of PlayerView, used to check that projections carry nothing extra. */
export const PLAYER_VIEW_KEYS = [
  'check',
  'clocks',
  'craters',
  'lastAction',
  'legalMoves',
  'missing',
  'moveList',
  'pieces',
  'players',
  'result',
  'turn',
  'you',
] as const satisfies readonly (keyof PlayerView)[];

export const VIEW_PIECE_KEYS = ['color', 'id', 'inverted', 'square', 'type'] as const satisfies readonly (keyof ViewPiece)[];
