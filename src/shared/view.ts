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
  /**
   * Extra art the viewer sees on the piece: the spy's mustache and glasses
   * (on the victim's screen), or the former knight's sword.
   */
  look: 'spy' | 'sword' | 'mech' | null;
  /** Troller only: a small badge on a disguised piece. Always null for the victim. */
  badge: 'spy' | 'cardboard' | null;
}

export interface ViewMove {
  from: Square;
  to: Square;
  promotion?: PromotionType;
}

/** Ongoing effects a screen shows: snow, strike costumes, the outage darkness. */
export type EffectKind = 'truce' | 'strike' | 'outage';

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
  /**
   * Moves the viewer may try but the host will refuse with a line (captures
   * during the Truce). The board offers them like legal moves.
   */
  refusedMoves: ViewMove[];
  /** Own pieces that react when selected instead of showing moves (striking pawns). */
  reactions: Square[];
  /** The Golf Swing, when the viewer may use it now: White's queens and the mech's square. */
  golf: { mech: Square; queens: Square[] } | null;
  /** Ongoing effects to draw. */
  effects: EffectKind[];
  /** Squares the viewer can see, or null for the whole board (Lights Out hides the rest). */
  visible: Square[] | null;
  /** The bishop that left in the Bishop Schism, standing in the Sect area; null if none. */
  sect: 'light' | 'dark' | null;
  lastAction: Square[];
  /** Squares with the red check glow: a king in check (and, for the victim, an attacked cardboard king). */
  checks: Square[];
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
  'checks',
  'clocks',
  'craters',
  'effects',
  'golf',
  'lastAction',
  'legalMoves',
  'missing',
  'moveList',
  'pieces',
  'players',
  'reactions',
  'refusedMoves',
  'result',
  'sect',
  'turn',
  'visible',
  'you',
] as const satisfies readonly (keyof PlayerView)[];

export const VIEW_PIECE_KEYS = ['badge', 'color', 'id', 'inverted', 'look', 'square', 'type'] as const satisfies readonly (keyof ViewPiece)[];
