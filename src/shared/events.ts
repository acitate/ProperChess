import type { ClipId } from './clips';
import type { PieceId, Square } from './types';
import type { PlayerView } from './view';

export const EVENT_IDS = [
  'rookInversion',
  'spySoldier',
  'bishopSchism',
  'wololo',
  'christmasTruce',
  'megachessatron',
  'cardboardKing',
  'horseRunsAway',
  'pawnStrike',
  'lightsOut',
  'airStrike',
  'queenInsurance',
  'hrPromotion',
] as const;

export type EventId = (typeof EVENT_IDS)[number];

/** Display names, also used in the move list. */
export const EVENT_NAMES: Record<EventId, string> = {
  rookInversion: 'Rook Inversion',
  spySoldier: 'Spy Soldier',
  bishopSchism: 'Bishop Schism',
  wololo: 'Wololo',
  christmasTruce: 'Christmas Truce',
  megachessatron: 'Megachessatron',
  cardboardKing: 'Cardboard King',
  horseRunsAway: 'Horse Runs Away',
  pawnStrike: 'Pawn Strike',
  lightsOut: 'Lights Out',
  airStrike: 'Air Strike',
  queenInsurance: 'Queen Insurance',
  hrPromotion: 'HR Promotion',
};

/**
 * What each event's animation needs, already projected for the player who
 * watches it. Squares and ids refer to the board as it was before the event.
 */
export interface CutsceneParamsMap {
  rookInversion: { square: Square; pieceId: PieceId };
  airStrike: { square: Square; pieceId: PieceId };
  queenInsurance: { square: Square };
  hrPromotion: { square: Square; pieceId: PieceId };
  /** The head-to-head pawn pair that plays football. */
  christmasTruce: { white: Square; black: Square; whiteId: PieceId; blackId: PieceId };
  /** White's pawns, and the one nearest White's king (it holds the monarchy sign). */
  pawnStrike: { pawns: Square[]; monarchist: Square | null };
  /** Only the victim's screen goes dark. */
  lightsOut: { dark: boolean };
  /** The pawn leaves `from` and comes back on `to` in disguise. */
  spySoldier: { from: Square; to: Square; pieceId: PieceId };
  bishopSchism: { leaving: Square; leavingId: PieceId; staying: Square; stayingId: PieceId };
  wololo: { bishop: Square; bishopId: PieceId; pawn: Square; pawnId: PieceId };
  cardboardKing: { square: Square; pieceId: PieceId };
  horseRunsAway: { square: Square; pieceId: PieceId };
  /** Not events: moments of normal moves. The spy drops its disguise as it moves. */
  spyReveal: { square: Square; pieceId: PieceId };
  /** White captured the cardboard king: the cutout falls flat. */
  cardboardHit: { square: Square; pieceId: PieceId };
  /** Three pawns join the anchor, which becomes the mech. */
  megachessatron: { anchor: Square; anchorId: PieceId; parts: { square: Square; pieceId: PieceId }[] };
  /** White's queen swings at the mech and sends it out of the window. */
  golfSwing: { queen: Square; queenId: PieceId; mech: Square; mechId: PieceId };
  /** The finale: the board floods; White's king (if any) sinks. */
  finale: { kingId: PieceId | null };
}

export type CutsceneEventId = keyof CutsceneParamsMap;

export type CutsceneDescriptor = {
  [K in CutsceneEventId]: { eventId: K; params: CutsceneParamsMap[K]; clips: ClipId[] };
}[CutsceneEventId];

/** One new view for a player, with what to play before (cutscene) or alongside (clips) it. */
export interface ViewUpdate {
  view: PlayerView;
  cutscene?: CutsceneDescriptor;
  clips?: ClipId[];
}
