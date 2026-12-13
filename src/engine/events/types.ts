import type { ClipId } from '../../shared/clips';
import type { CutsceneDescriptor, EventId } from '../../shared/events';
import type { Color, Square } from '../../shared/types';
import type { GameState } from '../state';

/**
 * One troller event. The framework in index.ts adds what every event shares:
 * once-per-game use, validation, bookkeeping, notation and the turn change.
 * `input` is the list of squares the troller picked, in order.
 */
export interface EventDef {
  id: EventId;
  /** Prompt for each square the troller picks; empty for events without input. */
  steps: readonly string[];
  /** Picks from this index on are a set: they may be picked in any order (Megachessatron's parts). */
  unorderedFrom?: number;
  /** May be used again (Rook Inversion: once per rook). */
  repeatable?: boolean;
  /** The event's own conditions that do not depend on the input (move number, ...). */
  gate(s: GameState): boolean;
  /** An extra condition on the position after the event (besides the shared validation). */
  allowedAfter?(after: GameState): boolean;
  /** Every input that fits the event's shape, before validation. */
  inputs(s: GameState): Square[][];
  /** The event's own change, made to a copy of the state. */
  apply(s: GameState, input: readonly Square[]): void;
  /** Move-list text, from the state before the event. */
  label(s: GameState, input: readonly Square[]): string;
  /** Narration, from the state before the event. */
  clips(s: GameState, input: readonly Square[]): ClipId[];
  /** Squares to highlight as the last action. Defaults to the input. */
  highlight?(s: GameState, input: readonly Square[]): Square[];
  /** Animation parameters as `viewer` may see them. */
  cutscene(before: GameState, input: readonly Square[], viewer: Color, clips: ClipId[]): CutsceneDescriptor;
}
