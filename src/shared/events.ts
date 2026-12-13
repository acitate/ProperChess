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
